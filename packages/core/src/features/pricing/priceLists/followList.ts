import type { FollowRule } from "@openmers/db"
import { priceLists } from "@openmers/db"
import { and, eq, inArray, isNotNull, type SQL, sql } from "drizzle-orm"
import { alias } from "drizzle-orm/sqlite-core"
import { type AtomicStatement, type Platform, sqlStatement } from "../../../platform"
import { auditStatement } from "../../audit"
import { auditActorOf } from "../../catalog/products/types"
import { dailyRates, rateBetween } from "../rates/dailyRates"
import { type PricingCtx, PricingError } from "../types"

/** ISO minor-unit digits of a currency (JPY 0, USD 2, KWD 3). */
export function digitsOf(currency: string): number {
  const format = new Intl.NumberFormat("en-US", { style: "currency", currency })
  return format.resolvedOptions().maximumFractionDigits ?? 2
}

type List = { id: number; publicId: string; currency: string }

/** SQL of one followed amount in the target's minor units; a free item stays free. */
function followed(column: SQL, factor: number, ending: number | null): SQL {
  const raw = sql`${column} * ${factor}`
  const amount =
    ending === null
      ? sql`max(1, CAST(round(${raw}) AS INTEGER))`
      : sql`max(${ending || 100}, CAST(round((${raw} - ${ending}) / 100.0) AS INTEGER) * 100 + ${ending})`
  return sql`CASE WHEN ${column} IS NULL THEN NULL WHEN ${column} = 0 THEN 0 ELSE ${amount} END`
}

/**
 * Brings `target` in line with `source`: adds missing prices, moves the ones the rule wrote before and
 * drops those whose source is gone. `variants` narrows the work to these public ids; nothing is written
 * unless `guard` holds.
 */
export function followStatements(
  source: List,
  target: List,
  rule: FollowRule,
  now: number,
  { variants, guard }: { variants?: readonly string[]; guard?: SQL } = {},
): AtomicStatement[] {
  const factor =
    rule.rate *
    (1 + rule.percent / 100) *
    10 ** (digitsOf(target.currency) - digitsOf(source.currency))
  const chosen = variants
    ? sql`AND "variant_id" IN (SELECT "id" FROM "product_variants"
        WHERE "public_id" IN (SELECT value FROM json_each(${JSON.stringify(variants)})))`
    : sql``
  const only = guard ? sql`${chosen} AND ${guard}` : chosen
  return [
    sqlStatement(sql`INSERT INTO "prices" ("price_list_id", "variant_id", "min_qty", "amount",
        "compare_at_amount", "currency", "derived", "created_at", "updated_at")
      SELECT ${target.id}, "variant_id", "min_qty", ${followed(sql`"amount"`, factor, rule.ending)},
        ${rule.compareAt === false ? sql`NULL` : followed(sql`"compare_at_amount"`, factor, rule.ending)}, ${target.currency}, 1, ${now}, ${now}
      FROM "prices" WHERE "price_list_id" = ${source.id} ${only}
      ON CONFLICT ("price_list_id", "variant_id", "min_qty") DO UPDATE SET
        "amount" = excluded."amount", "compare_at_amount" = excluded."compare_at_amount",
        "updated_at" = excluded."updated_at"
      WHERE "prices"."derived" = 1 AND ("prices"."amount" <> excluded."amount"
        OR "prices"."compare_at_amount" IS NOT excluded."compare_at_amount")`),
    sqlStatement(sql`DELETE FROM "prices" WHERE "price_list_id" = ${target.id} AND "derived" = 1 ${only}
      AND NOT EXISTS (SELECT 1 FROM "prices" s WHERE s."price_list_id" = ${source.id}
        AND s."variant_id" = "prices"."variant_id" AND s."min_qty" = "prices"."min_qty")`),
  ]
}

/** Prices the rule of this list gives these variants again; nothing when it follows no list. */
export async function refollowStatements(
  db: Platform["db"],
  list: List,
  variants: readonly string[],
  now: number,
): Promise<AtomicStatement[]> {
  const source = alias(priceLists, "source")
  const [row] = await db
    .select({
      rule: priceLists.followRule,
      source: { id: source.id, publicId: source.publicId, currency: source.currency },
    })
    .from(priceLists)
    .innerJoin(source, eq(source.id, priceLists.fxSourcePriceListId))
    .where(eq(priceLists.id, list.id))
  return row?.rule ? followStatements(row.source, list, row.rule, now, { variants }) : []
}

/** After prices of these lists changed: the lists that follow them change too. */
export async function updateFollowers(
  p: Pick<Platform, "db" | "atomic" | "purge">,
  sourceIds: readonly number[],
  variants: readonly string[],
  now: number,
): Promise<void> {
  if (sourceIds.length === 0) return
  const lists = { id: priceLists.id, publicId: priceLists.publicId, currency: priceLists.currency }
  const followers = await p.db
    .select({ ...lists, rule: priceLists.followRule, sourceId: priceLists.fxSourcePriceListId })
    .from(priceLists)
    .where(
      and(
        inArray(priceLists.fxSourcePriceListId, [...sourceIds]),
        isNotNull(priceLists.followRule),
      ),
    )
  if (followers.length === 0) return
  const sources = await p.db
    .select(lists)
    .from(priceLists)
    .where(inArray(priceLists.id, [...sourceIds]))
  await p.atomic(
    followers.flatMap(({ rule, sourceId, ...target }) => {
      const source = sources.find((list) => list.id === sourceId)
      return source && rule ? followStatements(source, target, rule, now, { variants }) : []
    }),
  )
  await p.purge(followers.map((list) => `pl:${list.publicId}`))
}

export type FollowInput = {
  publicId: string
  /** `null`: the list stops following; its prices stay as they are and count as typed in. */
  follow: (FollowRule & { sourcePublicId: string }) | null
  /** Prices typed in by hand give way to the rule where the source has a price. */
  overwrite?: boolean
}

/** Makes a list follow another one of the channel (every price at once), or stop. */
export async function followPriceList(ctx: PricingCtx, input: FollowInput): Promise<void> {
  const { platform: p, now, channel } = ctx
  const rows = await p.db
    .select({
      id: priceLists.id,
      publicId: priceLists.publicId,
      currency: priceLists.currency,
      includesTax: priceLists.includesTax,
      rule: priceLists.followRule,
      sourceId: priceLists.fxSourcePriceListId,
    })
    .from(priceLists)
    .where(eq(priceLists.channelId, channel.id))
  const target = rows.find((row) => row.publicId === input.publicId)
  if (!target) throw new PricingError("NOT_FOUND", "price list not found")
  const audit = auditStatement(
    p.db,
    {
      actor: auditActorOf(ctx),
      action: "prices:write",
      entityType: "price_list",
      entityPublicId: input.publicId,
      channelId: channel.id,
      after: { publicId: input.publicId, follow: input.follow },
      requestId: ctx.requestId,
    },
    now,
  )
  const set = (values: Partial<typeof priceLists.$inferInsert>) =>
    p.db
      .update(priceLists)
      .set({ ...values, updatedAt: now })
      .where(eq(priceLists.id, target.id))
      .toSQL()
  if (!input.follow) {
    await p.atomic([
      set({ followRule: null, fxSourcePriceListId: null }),
      sqlStatement(sql`UPDATE "prices" SET "derived" = 0 WHERE "price_list_id" = ${target.id}`),
      audit,
    ])
    return
  }
  const { sourcePublicId, ...rule } = input.follow
  const source = rows.find((row) => row.publicId === sourcePublicId)
  if (!source) throw new PricingError("NOT_FOUND", "source price list not found")
  const wrong =
    target.id === channel.defaultPriceListId
      ? "the shop's main price list cannot follow another"
      : source.id === target.id || source.rule
        ? "choose a list whose prices are typed in"
        : rows.some((row) => row.rule && row.sourceId === target.id)
          ? "another list follows this one"
          : source.currency === target.currency && source.includesTax !== target.includesTax
            ? "both lists must treat tax the same way"
            : source.currency === target.currency && rule.rate !== 1
              ? "the rate is 1 within one currency"
              : null
  if (wrong) throw new PricingError("INVALID_INPUT", wrong)
  if (rule.autoRate) {
    const rate = rateBetween(await dailyRates(p), source.currency, target.currency)
    if (rate === null || source.currency === target.currency) {
      throw new PricingError("INVALID_INPUT", "there is no daily rate between these currencies")
    }
    rule.rate = rate
  }
  await p.atomic([
    set({ followRule: rule, fxSourcePriceListId: source.id }),
    ...(input.overwrite
      ? [
          sqlStatement(sql`UPDATE "prices" SET "derived" = 1 WHERE "price_list_id" = ${target.id}
            AND EXISTS (SELECT 1 FROM "prices" s WHERE s."price_list_id" = ${source.id}
              AND s."variant_id" = "prices"."variant_id" AND s."min_qty" = "prices"."min_qty")`),
        ]
      : []),
    ...followStatements(source, target, rule, now),
    audit,
  ])
  await p.purge([`pl:${target.publicId}`])
}
