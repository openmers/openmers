import { channels, markets, priceLists, settings } from "@openmers/db"
import { and, eq, sql } from "drizzle-orm"
import { type AtomicStatement, affected, sqlStatement } from "../../platform"
import { auditStatement } from "../audit"
import { auditActorOf } from "../catalog/products/types"
import { ChannelError } from "../channels"
import { fullReindexJob } from "../outbox"
import { createPriceList, followStatements } from "../pricing"
import { SETTINGS_VERSION_KEY } from "../settings/registry"
import { type LoadedPlan, loadPlan } from "./plan"
import type { CurrencyChangeCtx } from "./types"

export type ChangeCurrencyInput = {
  currency: string
  /** The `settings_version` the caller saw. */
  version: number
  /** One unit of the old currency in the new one; needed when the plan says `needsRate`. */
  rate?: number
  /** Gives variants without a price in the new currency their old one times the rate. */
  fillPrices?: boolean
  /** Buyers cannot pay in the old currency any more; its markets are turned off. */
  removeOld?: boolean
}

function assertPossible({ plan }: LoadedPlan, input: ChangeCurrencyInput): void {
  if (
    plan.items.some((item) => !item.after) ||
    (input.fillPrices && plan.missing.count > 0 && !plan.rate)
  ) {
    throw new ChannelError("INVALID_CHANNEL", `give a rate: 1 ${plan.from} in ${plan.to}`)
  }
  const shared = plan.items.filter((item) => item.shared).map((item) => item.name)
  if (shared.length > 0) {
    throw new ChannelError(
      "IN_USE",
      `used by other channels too, make a copy for each channel first: ${shared.join(", ")}`,
    )
  }
  if (input.removeOld && plan.removal.giftCards + plan.removal.storeCredits > 0) {
    throw new ChannelError(
      "IN_USE",
      `${plan.from} cannot be removed: customers hold gift cards or store credit in it`,
    )
  }
}

/** The new currency needs a main list; an empty one left behind by a refused change does no harm. */
async function targetList(ctx: CurrencyChangeCtx, { target, source, plan, row }: LoadedPlan) {
  if (target) return target
  const { publicId } = await createPriceList(ctx, {
    name: plan.to,
    currency: plan.to,
    type: "base",
    includesTax: source?.includesTax ?? row.pricesIncludeTax,
  })
  const [list] = await ctx.platform.db
    .select()
    .from(priceLists)
    .where(eq(priceLists.publicId, publicId))
  if (!list) throw new Error("price list was not created")
  return list
}

/**
 * Makes another currency the channel's default and turns every amount written in the old one, in one
 * `atomic()`. Orders keep the currency they were placed in. `false`: the channel changed meanwhile.
 */
// shortcut: a fee or discount saved by someone else between the read and the write is overwritten; compare `updated_at` per row if that happens.
export async function changeCurrency(
  ctx: CurrencyChangeCtx,
  input: ChangeCurrencyInput,
): Promise<boolean> {
  const loaded = await loadPlan(ctx, input)
  const { plan, found, source, row } = loaded
  if (plan.version !== input.version) return false
  assertPossible(loaded, input)
  const { platform: p, now } = ctx
  const target = await targetList(ctx, loaded)
  const guard = sql`EXISTS (SELECT 1 FROM "channels" c
    WHERE c."id" = ${row.id} AND c."settings_version" = ${input.version})`
  const kept = row.currencies.filter(
    (code) => code !== plan.to && !(input.removeOld && code === plan.from),
  )
  const currencies = [plan.to, ...kept]

  // the main list holds typed prices; it cannot follow another one
  const typed = sqlStatement(
    sql`UPDATE "prices" SET "derived" = 0 WHERE "price_list_id" = ${target.id} AND "derived" = 1 AND ${guard}`,
  )
  const pricing: AtomicStatement[] = [
    typed,
    p.db
      .update(priceLists)
      .set({ followRule: null, fxSourcePriceListId: null, updatedAt: now })
      .where(and(eq(priceLists.id, target.id), guard))
      .toSQL(),
  ]
  if (input.fillPrices && source && plan.rate && plan.missing.count > 0) {
    const unpriced = sql`"variant_id" NOT IN (SELECT t."variant_id" FROM "prices" t
      WHERE t."price_list_id" = ${target.id}) AND ${guard}`
    const rule = { rate: plan.rate, percent: 0, ending: null }
    pricing.push(...followStatements(source, target, rule, now, { guard: unpriced }), typed)
  }

  const result = await p.atomic([
    auditStatement(
      p.db,
      {
        actor: auditActorOf(ctx),
        action: "channels:update",
        entityType: "channel",
        entityPublicId: row.publicId,
        channelId: row.id,
        before: { defaultCurrency: plan.from, currencies: row.currencies },
        after: {
          defaultCurrency: plan.to,
          currencies,
          rate: plan.rate,
          filledPrices: input.fillPrices ? plan.missing.count : 0,
          changed: plan.items.map(({ kind, id, before, after }) => ({ kind, id, before, after })),
        },
        requestId: ctx.requestId,
      },
      now,
      guard,
    ),
    ...pricing,
    ...found.map(({ write }) => write(guard)),
    p.db
      .update(settings)
      .set({ value: sql`${settings.value} + 1`, updatedAt: now })
      .where(and(eq(settings.scope, "global"), eq(settings.key, SETTINGS_VERSION_KEY), guard))
      .toSQL(),
    ...(input.removeOld
      ? [
          p.db
            .update(markets)
            .set({ enabled: false, updatedAt: now })
            .where(and(eq(markets.channelId, row.id), eq(markets.currency, plan.from), guard))
            .toSQL(),
        ]
      : []),
    // catalog index rows carry the channel's currency and main price
    fullReindexJob(p, 0, now, guard),
    p.db
      .update(channels)
      .set({
        defaultCurrency: plan.to,
        currencies,
        defaultPriceListId: target.id,
        settingsVersion: sql`${channels.settingsVersion} + 1`,
        updatedAt: now,
      })
      .where(and(eq(channels.id, row.id), eq(channels.settingsVersion, input.version)))
      .toSQL(),
  ])
  if (!affected(result, result.length - 1)) return false
  await p.purge([`pl:${target.publicId}`])
  return true
}
