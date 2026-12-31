import { OFFER_CONFIGS, type OfferKind, offerAudience } from "@openmers/contract"
import { offers } from "@openmers/db"
import { eq } from "drizzle-orm"
import type { z } from "zod"
import { type AuditActor, auditStatement } from "../audit"
import { newPublicId, PUBLIC_ID_PREFIXES } from "../ids"
import { syncPromotions } from "./promotions"
import { getOffer, loadOffer, statusOf } from "./read"
import { type OfferCtx, OfferError, type OfferFields, type OfferView } from "./types"

function audit(ctx: OfferCtx, publicId: string, action: string) {
  const { type } = ctx.actor
  const actor: AuditActor =
    type === "admin" || type === "app" || type === "apiKey"
      ? { type, id: ctx.actor.id }
      : { type: "system" }
  return auditStatement(
    ctx.platform.db,
    {
      actor,
      action: `offers:${action}`,
      entityType: "offer",
      entityPublicId: publicId,
      channelId: ctx.channel.id,
      after: { publicId },
      requestId: ctx.requestId,
    },
    ctx.now,
  )
}

/** Names the setting that does not fit, so the assistant can put it right. */
function read<T>(schema: z.ZodType<T>, value: unknown): T {
  const parsed = schema.safeParse(value)
  if (parsed.success) return parsed.data
  const [issue] = parsed.error.issues
  throw new OfferError("INVALID_INPUT", `${issue?.path.join(".") || "config"}: ${issue?.message}`)
}

function configOf(kind: OfferKind, value: Record<string, unknown>): Record<string, unknown> {
  const unknown = Object.keys(value).find((key) => !(key in OFFER_CONFIGS[kind].shape))
  if (unknown) throw new OfferError("INVALID_INPUT", `${unknown}: ${kind} has no such setting`)
  return read<Record<string, unknown>>(
    OFFER_CONFIGS[kind] as z.ZodType<Record<string, unknown>>,
    value,
  )
}

function checked(kind: OfferKind, fields: OfferFields) {
  const name = fields.name.trim()
  if (!name) throw new OfferError("INVALID_INPUT", "name cannot be empty")
  const { startsAt, endsAt } = fields
  if (startsAt !== null && endsAt !== null && startsAt >= endsAt) {
    throw new OfferError("INVALID_INPUT", "start must be before end")
  }
  return {
    name,
    startsAt,
    endsAt,
    config: configOf(kind, fields.config),
    audience: read(offerAudience, fields.audience),
  }
}

/** A draft; the shop shows nothing of it before it is published. */
export async function createOffer(
  ctx: OfferCtx,
  input: { kind: OfferKind; name: string } & Partial<OfferFields>,
): Promise<OfferView> {
  const { kind, name, startsAt = null, endsAt = null, config = {}, audience = {} } = input
  const values = checked(kind, { name, startsAt, endsAt, config, audience })
  const { platform: p, now, channel } = ctx
  const publicId = newPublicId(PUBLIC_ID_PREFIXES.offers)
  await p.atomic([
    p.db
      .insert(offers)
      .values({
        ...values,
        kind,
        publicId,
        channelId: channel.id,
        promotions: [],
        createdAt: now,
        updatedAt: now,
      })
      .toSQL(),
    audit(ctx, publicId, "create"),
  ])
  return getOffer(ctx, publicId)
}

/** Settings that are left out stay; a nested one is given whole. */
export async function updateOffer(
  ctx: OfferCtx,
  input: { publicId: string } & Partial<OfferFields>,
): Promise<OfferView> {
  const { publicId, config, audience, ...rest } = input
  const row = await loadOffer(ctx, publicId)
  const { name, startsAt, endsAt } = row
  const values = checked(row.kind as OfferKind, {
    name,
    startsAt,
    endsAt,
    ...rest,
    config: { ...row.config, ...config },
    audience: { ...row.audience, ...audience },
  })
  const promotions =
    row.state === "active" ? await syncPromotions(ctx, { ...row, ...values }, true) : row.promotions
  await save(ctx, row.id, publicId, "update", { ...values, promotions })
  return getOffer(ctx, publicId)
}

async function save(
  ctx: OfferCtx,
  id: number,
  publicId: string,
  action: string,
  values: Partial<typeof offers.$inferInsert>,
): Promise<void> {
  const { platform: p, now } = ctx
  await p.atomic([
    p.db
      .update(offers)
      .set({ ...values, updatedAt: now })
      .where(eq(offers.id, id))
      .toSQL(),
    audit(ctx, publicId, action),
  ])
}

/** Live from its start; at once without one, or when the start is past. */
export async function publishOffer(ctx: OfferCtx, publicId: string): Promise<OfferView> {
  const row = await loadOffer(ctx, publicId)
  if (row.endsAt !== null && row.endsAt <= ctx.now) {
    throw new OfferError("INVALID_STATE", "its end is past: give it a later one first")
  }
  if (row.state !== "active") {
    const promotions = await syncPromotions(ctx, row, true)
    await save(ctx, row.id, publicId, "publish", { state: "active", promotions })
  }
  return getOffer(ctx, publicId)
}

export async function pauseOffer(ctx: OfferCtx, publicId: string): Promise<OfferView> {
  const row = await loadOffer(ctx, publicId)
  if (statusOf(row, ctx.now) === "draft") {
    throw new OfferError("INVALID_STATE", "a draft is not live")
  }
  if (row.state !== "paused") {
    const promotions = await syncPromotions(ctx, row, false)
    await save(ctx, row.id, publicId, "pause", { state: "paused", promotions })
  }
  return getOffer(ctx, publicId)
}

/** A draft with the same settings and no dates. */
export async function duplicateOffer(ctx: OfferCtx, publicId: string): Promise<OfferView> {
  const { kind, name, config, audience } = await getOffer(ctx, publicId)
  return createOffer(ctx, { kind, name: `${name.slice(0, 196)} (2)`, config, audience })
}

export async function deleteOffer(ctx: OfferCtx, publicId: string): Promise<void> {
  const row = await loadOffer(ctx, publicId)
  await syncPromotions(ctx, row, false, true)
  const { platform: p } = ctx
  await p.atomic([
    p.db.delete(offers).where(eq(offers.id, row.id)).toSQL(),
    audit(ctx, publicId, "delete"),
  ])
}
