import { media, mediaChannels, productAssets, products } from "@openmers/db"
import { and, asc, eq, inArray, isNull, like } from "drizzle-orm"
import type { AtomicStatement } from "../../../platform"
import { auditStatement } from "../../audit"
import { enqueueStatement } from "../../outbox"
import { reindexJob } from "./statements"
import { auditActorOf, type CatalogCtx, CatalogError } from "./types"

export type ProductMediaItem = {
  id: string
  fileName: string | null
  key: string
  width: number | null
  height: number | null
  sizes: number[]
}

const view = {
  id: media.publicId,
  fileName: media.fileName,
  key: media.key,
  width: media.width,
  height: media.height,
  sizes: media.sizes,
}
/** What the storefront can show; the same rule as the catalog index. */
const shown = and(eq(media.status, "ready"), eq(media.bucket, "public"))
/** Images of the product itself; those of a variant or an option value are left alone. */
const ownLevel = and(isNull(productAssets.variantId), isNull(productAssets.optionValueId))

async function productRowId(ctx: Pick<CatalogCtx, "platform">, publicId: string): Promise<number> {
  const [row] = await ctx.platform.db
    .select({ id: products.id })
    .from(products)
    .where(and(eq(products.publicId, publicId), isNull(products.deletedAt)))
    .limit(1)
  if (!row) throw new CatalogError("NOT_FOUND", "product not found")
  return row.id
}

/** The product's images in display order. */
export async function getProductMedia(
  ctx: Pick<CatalogCtx, "platform">,
  publicId: string,
): Promise<ProductMediaItem[]> {
  const productId = await productRowId(ctx, publicId)
  const rows = await ctx.platform.db
    .select(view)
    .from(productAssets)
    .innerJoin(media, eq(media.id, productAssets.assetId))
    .where(and(eq(productAssets.productId, productId), ownLevel, shown))
    .orderBy(asc(productAssets.position), asc(productAssets.id))
  return rows.map((row) => ({ ...row, sizes: row.sizes ?? [] }))
}

/** Replaces the product's images; every id must be a public image of the channel's media library. */
export async function setProductMedia(
  ctx: CatalogCtx,
  input: { publicId: string; mediaIds: readonly string[] },
): Promise<ProductMediaItem[]> {
  const p = ctx.platform
  const { publicId, mediaIds } = input
  if (new Set(mediaIds).size !== mediaIds.length) {
    throw new CatalogError("INVALID_INPUT", "the same image is listed twice")
  }
  const productId = await productRowId(ctx, publicId)
  const rows =
    mediaIds.length === 0
      ? []
      : await p.db
          .select({ rowId: media.id, id: media.publicId })
          .from(media)
          .innerJoin(mediaChannels, eq(mediaChannels.mediaId, media.id))
          .where(
            and(
              inArray(media.publicId, [...mediaIds]),
              eq(mediaChannels.channelId, ctx.channel.id),
              isNull(media.ownerKind),
              like(media.mime, "image/%"),
              shown,
            ),
          )
  const rowIds = new Map(rows.map((row) => [row.id, row.rowId]))
  const assets = mediaIds.map((id, position) => {
    const assetId = rowIds.get(id)
    if (assetId === undefined) {
      throw new CatalogError("INVALID_INPUT", `${id} is not an image of the media library`)
    }
    return { productId, assetId, position, createdAt: ctx.now }
  })
  const stmts: AtomicStatement[] = [
    p.db
      .delete(productAssets)
      .where(and(eq(productAssets.productId, productId), ownLevel))
      .toSQL(),
    ...assets.map((asset) => p.db.insert(productAssets).values(asset).toSQL()),
    auditStatement(
      p.db,
      {
        actor: auditActorOf(ctx),
        action: "products:write",
        entityType: "product",
        entityPublicId: publicId,
        channelId: ctx.channel.id,
        after: { publicId, mediaIds: [...mediaIds] },
        requestId: ctx.requestId,
      },
      ctx.now,
    ),
    enqueueStatement(p.db, reindexJob(publicId, ctx.requestId), ctx.now),
  ]
  await p.atomic(stmts)
  return getProductMedia(ctx, publicId)
}
