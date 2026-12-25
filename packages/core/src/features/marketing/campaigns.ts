import { toSlug } from "@openmers/contract/slug"
import { type MarketingLink, marketingCampaigns } from "@openmers/db"
import { and, eq } from "drizzle-orm"
import { auditStatement } from "../audit"
import { auditActorOf } from "../customers/account/auditActor"
import { encodeCrockford, newPublicId, PUBLIC_ID_PREFIXES } from "../ids"
import { getMarketingCampaign, type MarketingCampaign } from "./read"
import { type MarketingCtx, MarketingError, type MarketingFields } from "./types"

const randomCode = () => encodeCrockford(crypto.getRandomValues(new Uint8Array(7)), 7).toLowerCase()

/** As a visit writes it down: `utm_campaign` is compared in small letters. */
const counted = (name: string) => name.trim().toLowerCase().slice(0, 100)

/** A page of this shop; a pasted address of another site would send visitors away. */
function pathOf(typed: string): string {
  const path = typed.trim() || "/"
  const parsed = path.startsWith("/") ? new URL(path, "http://shop.invalid") : null
  if (parsed?.host !== "shop.invalid") {
    throw new MarketingError("INVALID_INPUT", "a link leads to a page of the shop: /products/mug")
  }
  return `${parsed.pathname}${parsed.search}${parsed.hash}`
}

function checked(fields: MarketingFields, known: readonly MarketingLink[]) {
  const name = fields.name.trim()
  if (!name) throw new MarketingError("INVALID_INPUT", "name cannot be empty")
  const codes = new Set(known.map((link) => link.code))
  const links = fields.links.map(({ code, path, source }) => ({
    // only a code of its own is kept: a made-up one could be another campaign's
    code: code && codes.has(code) ? code : randomCode(),
    path: pathOf(path),
    source: counted(source) || "link",
  }))
  if (new Set(links.map((link) => link.code)).size < links.length) {
    throw new MarketingError("INVALID_INPUT", "a link is given twice")
  }
  return { name, also: [...new Set(fields.also.map(counted).filter(Boolean))], links }
}

const audit = (ctx: MarketingCtx, publicId: string, action: string, after: unknown) =>
  auditStatement(
    ctx.platform.db,
    {
      actor: auditActorOf(ctx.actor),
      action: `marketing:${action}`,
      entityType: "marketing_campaign",
      entityPublicId: publicId,
      channelId: ctx.channel.id,
      after,
      requestId: ctx.requestId,
    },
    ctx.now,
  )

/** `code` is the `utm_campaign` of its links; without one it is made from the name. */
export async function createMarketingCampaign(
  ctx: MarketingCtx,
  { code, ...fields }: MarketingFields & { code?: string },
): Promise<MarketingCampaign> {
  const { platform: p, now, channel } = ctx
  const values = checked(fields, [])
  const publicId = newPublicId(PUBLIC_ID_PREFIXES.marketing_campaigns)
  const wanted = counted(code ?? "")
  let own = wanted || counted(toSlug(values.name, ctx.lang)) || randomCode()
  const [taken] = await p.db
    .select({ id: marketingCampaigns.id })
    .from(marketingCampaigns)
    .where(and(eq(marketingCampaigns.channelId, channel.id), eq(marketingCampaigns.code, own)))
  if (taken && wanted) {
    throw new MarketingError("CONFLICT", `another campaign already uses the code ${own}`)
  }
  if (taken) own = `${own.slice(0, 90)}-${randomCode()}`
  const row = { ...values, code: own, publicId, channelId: channel.id }
  await p.atomic([
    p.db
      .insert(marketingCampaigns)
      .values({ ...row, createdAt: now, updatedAt: now })
      .toSQL(),
    audit(ctx, publicId, "create", { name: row.name, code: own }),
  ])
  return getMarketingCampaign(ctx, publicId)
}

export async function updateMarketingCampaign(
  ctx: MarketingCtx,
  { publicId, ...patch }: { publicId: string } & Partial<MarketingFields>,
): Promise<MarketingCampaign> {
  const { name, also, links } = await getMarketingCampaign(ctx, publicId)
  const next = checked({ name, also, links, ...patch }, links)
  const { platform: p, now } = ctx
  await p.atomic([
    p.db
      .update(marketingCampaigns)
      .set({ ...next, updatedAt: now })
      .where(eq(marketingCampaigns.publicId, publicId))
      .toSQL(),
    audit(ctx, publicId, "update", next),
  ])
  return getMarketingCampaign(ctx, publicId)
}

/** Its short links lead to the home page from now on; what was counted stays under its code. */
export async function deleteMarketingCampaign(ctx: MarketingCtx, publicId: string): Promise<void> {
  const { name, code } = await getMarketingCampaign(ctx, publicId)
  const { platform: p } = ctx
  await p.atomic([
    p.db.delete(marketingCampaigns).where(eq(marketingCampaigns.publicId, publicId)).toSQL(),
    audit(ctx, publicId, "delete", { name, code }),
  ])
}
