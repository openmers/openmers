import { collections, pages, posts, products, productVariants } from "@openmers/db"
import { and, eq, isNotNull, sql } from "drizzle-orm"
import type { Ctx } from "../../ctx"
import { type AtomicStatement, affected } from "../../platform"
import type { AuditActor } from "../audit"
import { auditStatement } from "../audit"
import { BLOG, CATALOG_LISTINGS, PAGES } from "../cache"
import { reindexJob } from "../catalog"
import { enqueueStatement } from "../outbox"
import { revived, skuTaken } from "./skuTaken"

type RecoveryCtx = Pick<Ctx, "platform" | "actor" | "requestId" | "now" | "channel">

function auditActorOf(actor: Ctx["actor"]): AuditActor {
  if (actor.type === "admin" || actor.type === "app" || actor.type === "apiKey") {
    return { type: actor.type, id: actor.id }
  }
  return { type: "system" }
}

function guardOf(table: string, id: number, deletedAt: number) {
  return sql`EXISTS (SELECT 1 FROM ${sql.raw(`"${table}"`)} WHERE "id" = ${id} AND "deleted_at" = ${deletedAt})`
}

export type RecoverResult = "restored" | "not_found" | "unsupported" | "conflict"

async function restoreProduct(ctx: RecoveryCtx, publicId: string): Promise<RecoverResult> {
  const p = ctx.platform
  const [row] = await p.db
    .select({ id: products.id, version: products.version, deletedAt: products.deletedAt })
    .from(products)
    .where(and(eq(products.publicId, publicId), isNotNull(products.deletedAt)))
    .limit(1)
  if (!row || row.deletedAt === null) return "not_found"
  const revivedVariants = and(eq(revived.productId, row.id), eq(revived.deletedAt, row.deletedAt))
  if (await skuTaken(p, revivedVariants)) return "conflict"
  const next = row.version + 1
  const guard = guardOf("products", row.id, row.deletedAt)
  const stmts: AtomicStatement[] = [
    auditStatement(
      p.db,
      {
        actor: auditActorOf(ctx.actor),
        action: "products:restore",
        entityType: "product",
        entityPublicId: publicId,
        channelId: ctx.channel.id,
        after: { publicId, version: next, restored: true },
        requestId: ctx.requestId,
      },
      ctx.now,
      guard,
    ),
    enqueueStatement(p.db, reindexJob(publicId, ctx.requestId), ctx.now, guard),
    p.db
      .update(productVariants)
      .set({ deletedAt: null, version: sql`${productVariants.version} + 1`, updatedAt: ctx.now })
      .where(
        and(eq(productVariants.productId, row.id), eq(productVariants.deletedAt, row.deletedAt)),
      )
      .toSQL(),
    p.db
      .update(products)
      .set({ deletedAt: null, version: next, updatedAt: ctx.now })
      .where(and(eq(products.id, row.id), eq(products.deletedAt, row.deletedAt)))
      .toSQL(),
  ]
  const result = await p.atomic(stmts)
  return affected(result, stmts.length - 1) ? "restored" : "not_found"
}

async function restoreVariant(ctx: RecoveryCtx, publicId: string): Promise<RecoverResult> {
  const p = ctx.platform
  const [row] = await p.db
    .select({
      id: productVariants.id,
      version: productVariants.version,
      deletedAt: productVariants.deletedAt,
      productPublicId: products.publicId,
      productDeletedAt: products.deletedAt,
    })
    .from(productVariants)
    .innerJoin(products, eq(products.id, productVariants.productId))
    .where(and(eq(productVariants.publicId, publicId), isNotNull(productVariants.deletedAt)))
    .limit(1)
  if (!row || row.deletedAt === null) return "not_found"
  // A live variant under a deleted product would be an orphan; restore the product instead.
  if (row.productDeletedAt !== null) return "conflict"
  if (await skuTaken(p, eq(revived.id, row.id))) return "conflict"
  const next = row.version + 1
  const guard = guardOf("product_variants", row.id, row.deletedAt)
  const stmts: AtomicStatement[] = [
    auditStatement(
      p.db,
      {
        actor: auditActorOf(ctx.actor),
        action: "products:restore",
        entityType: "product_variant",
        entityPublicId: publicId,
        channelId: ctx.channel.id,
        after: { publicId, version: next, restored: true },
        requestId: ctx.requestId,
      },
      ctx.now,
      guard,
    ),
    enqueueStatement(p.db, reindexJob(row.productPublicId, ctx.requestId), ctx.now, guard),
    p.db
      .update(productVariants)
      .set({ deletedAt: null, version: next, updatedAt: ctx.now })
      .where(and(eq(productVariants.id, row.id), eq(productVariants.deletedAt, row.deletedAt)))
      .toSQL(),
  ]
  const result = await p.atomic(stmts)
  return affected(result, stmts.length - 1) ? "restored" : "not_found"
}

async function restorePage(ctx: RecoveryCtx, publicId: string): Promise<RecoverResult> {
  const p = ctx.platform
  const [row] = await p.db
    .select({ id: pages.id, version: pages.version, deletedAt: pages.deletedAt })
    .from(pages)
    .where(and(eq(pages.publicId, publicId), isNotNull(pages.deletedAt)))
    .limit(1)
  if (!row || row.deletedAt === null) return "not_found"
  const next = row.version + 1
  const guard = guardOf("pages", row.id, row.deletedAt)
  const stmts: AtomicStatement[] = [
    auditStatement(
      p.db,
      {
        actor: auditActorOf(ctx.actor),
        action: "pages:restore",
        entityType: "page",
        entityPublicId: publicId,
        channelId: ctx.channel.id,
        after: { publicId, version: next, restored: true },
        requestId: ctx.requestId,
      },
      ctx.now,
      guard,
    ),
    p.db
      .update(pages)
      .set({ deletedAt: null, version: next, updatedAt: ctx.now })
      .where(and(eq(pages.id, row.id), eq(pages.deletedAt, row.deletedAt)))
      .toSQL(),
  ]
  const result = await p.atomic(stmts)
  if (!affected(result, stmts.length - 1)) return "not_found"
  await p.purge([PAGES])
  return "restored"
}

async function restorePost(ctx: RecoveryCtx, publicId: string): Promise<RecoverResult> {
  const p = ctx.platform
  const [row] = await p.db
    .select({ id: posts.id, version: posts.version, deletedAt: posts.deletedAt })
    .from(posts)
    .where(and(eq(posts.publicId, publicId), isNotNull(posts.deletedAt)))
    .limit(1)
  if (!row || row.deletedAt === null) return "not_found"
  const next = row.version + 1
  const guard = guardOf("posts", row.id, row.deletedAt)
  const stmts: AtomicStatement[] = [
    auditStatement(
      p.db,
      {
        actor: auditActorOf(ctx.actor),
        action: "pages:restore",
        entityType: "post",
        entityPublicId: publicId,
        channelId: ctx.channel.id,
        after: { publicId, version: next, restored: true },
        requestId: ctx.requestId,
      },
      ctx.now,
      guard,
    ),
    p.db
      .update(posts)
      .set({ deletedAt: null, version: next, updatedAt: ctx.now })
      .where(and(eq(posts.id, row.id), eq(posts.deletedAt, row.deletedAt)))
      .toSQL(),
  ]
  const result = await p.atomic(stmts)
  if (!affected(result, stmts.length - 1)) return "not_found"
  await p.purge([BLOG])
  return "restored"
}

async function restoreCollection(ctx: RecoveryCtx, publicId: string): Promise<RecoverResult> {
  const p = ctx.platform
  const [row] = await p.db
    .select({ id: collections.id, version: collections.version, deletedAt: collections.deletedAt })
    .from(collections)
    .where(and(eq(collections.publicId, publicId), isNotNull(collections.deletedAt)))
    .limit(1)
  if (!row || row.deletedAt === null) return "not_found"
  const next = row.version + 1
  const guard = guardOf("collections", row.id, row.deletedAt)
  const stmts: AtomicStatement[] = [
    auditStatement(
      p.db,
      {
        actor: auditActorOf(ctx.actor),
        action: "products:restore",
        entityType: "collection",
        entityPublicId: publicId,
        channelId: ctx.channel.id,
        after: { publicId, version: next, restored: true },
        requestId: ctx.requestId,
      },
      ctx.now,
      guard,
    ),
    p.db
      .update(collections)
      .set({ deletedAt: null, version: next, updatedAt: ctx.now })
      .where(and(eq(collections.id, row.id), eq(collections.deletedAt, row.deletedAt)))
      .toSQL(),
  ]
  const result = await p.atomic(stmts)
  if (!affected(result, stmts.length - 1)) return "not_found"
  await p.purge([CATALOG_LISTINGS])
  return "restored"
}

/** Clears `deleted_at` on a soft-deleted record; kinds without a soft-delete column are unsupported. */
export async function recoverAgentDraft(
  ctx: RecoveryCtx,
  input: { kind: string; publicId: string },
): Promise<RecoverResult> {
  if (input.kind === "product") return restoreProduct(ctx, input.publicId)
  if (input.kind === "variant") return restoreVariant(ctx, input.publicId)
  if (input.kind === "page") return restorePage(ctx, input.publicId)
  if (input.kind === "post") return restorePost(ctx, input.publicId)
  if (input.kind === "collection") return restoreCollection(ctx, input.publicId)
  return "unsupported"
}
