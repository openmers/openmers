import {
  media,
  mediaChannels,
  optionValues,
  productAssets,
  productOptions,
  products,
} from "@openmers/db"
import { and, asc, eq, inArray, isNull, like, or } from "drizzle-orm"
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
  alt: string | null
  mime: string | null
}

const view = {
  id: media.publicId,
  fileName: media.fileName,
  key: media.key,
  width: media.width,
  height: media.height,
  sizes: media.sizes,
  alt: media.alt,
  mime: media.mime,
}
/** What the storefront can show; the same rule as the catalog index. */
const shown = and(eq(media.status, "ready"), eq(media.bucket, "public"))

/** An option value by its codes; missing means the product's own images. */
export type MediaOptionValue = { option: string; value: string }

async function productRowId(ctx: Pick<CatalogCtx, "platform">, publicId: string): Promise<number> {
  const [row] = await ctx.platform.db
    .select({ id: products.id })
    .from(products)
    .where(and(eq(products.publicId, publicId), isNull(products.deletedAt)))
    .limit(1)
  if (!row) throw new CatalogError("NOT_FOUND", "product not found")
  return row.id
}

async function optionValueRowId(
  ctx: Pick<CatalogCtx, "platform">,
  productId: number,
  target: MediaOptionValue | undefined,
): Promise<number | null> {
  if (!target) return null
  const [row] = await ctx.platform.db
    .select({ id: optionValues.id })
    .from(optionValues)
    .innerJoin(productOptions, eq(productOptions.id, optionValues.optionId))
    .where(
      and(
        eq(productOptions.productId, productId),
        eq(productOptions.code, target.option),
        eq(optionValues.code, target.value),
      ),
    )
    .limit(1)
  if (!row) throw new CatalogError("NOT_FOUND", "option value not found")
  return row.id
}

/** Only the images of that level; a variant's own images are left alone. */
const atLevel = (productId: number, optionValueId: number | null) =>
  and(
    eq(productAssets.productId, productId),
    isNull(productAssets.variantId),
    optionValueId === null
      ? isNull(productAssets.optionValueId)
      : eq(productAssets.optionValueId, optionValueId),
  )

/** The product's (or one option value's) images in display order. */
export async function getProductMedia(
  ctx: Pick<CatalogCtx, "platform">,
  publicId: string,
  optionValue?: MediaOptionValue,
): Promise<ProductMediaItem[]> {
  const productId = await productRowId(ctx, publicId)
  const optionValueId = await optionValueRowId(ctx, productId, optionValue)
  const rows = await ctx.platform.db
    .select(view)
    .from(productAssets)
    .innerJoin(media, eq(media.id, productAssets.assetId))
    .where(and(atLevel(productId, optionValueId), shown))
    .orderBy(asc(productAssets.position), asc(productAssets.id))
  return rows.map((row) => ({ ...row, sizes: row.sizes ?? [] }))
}

/** Replaces the images of the product or one option value; every id must be a public image of the channel's media library. */
export async function setProductMedia(
  ctx: CatalogCtx,
  input: { publicId: string; mediaIds: readonly string[]; optionValue?: MediaOptionValue },
): Promise<ProductMediaItem[]> {
  const p = ctx.platform
  const { publicId, mediaIds } = input
  if (new Set(mediaIds).size !== mediaIds.length) {
    throw new CatalogError("INVALID_INPUT", "the same image is listed twice")
  }
  const productId = await productRowId(ctx, publicId)
  const optionValueId = await optionValueRowId(ctx, productId, input.optionValue)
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
              or(like(media.mime, "image/%"), like(media.mime, "video/%")),
              shown,
            ),
          )
  const rowIds = new Map(rows.map((row) => [row.id, row.rowId]))
  const assets = mediaIds.map((id, position) => {
    const assetId = rowIds.get(id)
    if (assetId === undefined) {
      throw new CatalogError("INVALID_INPUT", `${id} is not an image or video of the media library`)
    }
    return { productId, optionValueId, assetId, position, createdAt: ctx.now }
  })
  const stmts: AtomicStatement[] = [
    p.db.delete(productAssets).where(atLevel(productId, optionValueId)).toSQL(),
    ...assets.map((asset) => p.db.insert(productAssets).values(asset).toSQL()),
    auditStatement(
      p.db,
      {
        actor: auditActorOf(ctx),
        action: "products:write",
        entityType: "product",
        entityPublicId: publicId,
        channelId: ctx.channel.id,
        after: { publicId, mediaIds: [...mediaIds], optionValue: input.optionValue },
        requestId: ctx.requestId,
      },
      ctx.now,
    ),
    enqueueStatement(p.db, reindexJob(publicId, ctx.requestId), ctx.now),
  ]
  await p.atomic(stmts)
  return getProductMedia(ctx, publicId, input.optionValue)
}
