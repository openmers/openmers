import { channels, settings } from "@openmers/db"
import { and, eq, inArray, sql } from "drizzle-orm"
import { type AtomicStatement, sqlStatement } from "../../../platform"
import { RETURN_RULES_KEY, type ReturnRules } from "../../settings/returnRules"
import { SHIPPING_OPTIONS_KEY, type ShippingOptions } from "../../shipping/options"
import { deliveryRuleAmounts } from "../amounts"
import { convertWith, type Found, type ItemsInput } from "../collect"

/** Delivery rules and the return fee are settings of the channel. */
export async function settingItems({ db, channel, change, now }: ItemsInput): Promise<Found[]> {
  const rows = await db
    .select({ id: settings.id, key: settings.key, value: settings.value })
    .from(settings)
    .where(
      and(
        eq(settings.scope, "channel"),
        eq(settings.scopeId, channel.id),
        inArray(settings.key, [SHIPPING_OPTIONS_KEY, RETURN_RULES_KEY]),
      ),
    )
  const same = { typed: false, shared: false }
  return rows.flatMap((row): Found[] => {
    const save = (value: unknown, guard: Parameters<Found["write"]>[0]): AtomicStatement =>
      sqlStatement(sql`UPDATE "settings" SET "value" = ${JSON.stringify(value)}, "updated_at" = ${now}
        WHERE "id" = ${row.id} AND ${guard}`)
    if (row.key === RETURN_RULES_KEY) {
      const rules = row.value as ReturnRules
      const { value, before, after, any } = convertWith(change, (next) => next(rules.shippingFee))
      if (!any) return []
      return [
        {
          item: { kind: "returns", id: row.key, name: "", before, after, ...same },
          write: (guard) => save({ ...rules, shippingFee: value }, guard),
        },
      ]
    }
    const options = row.value as ShippingOptions
    // one row holds every rule, so the first found item writes them all
    const found = (options.rules ?? []).map((rule) => ({
      rule,
      ...convertWith(change, (next) => deliveryRuleAmounts(rule, next)),
    }))
    const all = { ...options, rules: found.map((entry) => entry.value) }
    return found
      .filter((entry) => entry.any)
      .map(({ rule, before, after }) => ({
        item: { kind: "deliveryRule", id: rule.id, name: rule.name, before, after, ...same },
        write: (guard) => save(all, guard),
      }))
  })
}

/** The channel's least order amount, unless one was typed in for the new currency. */
export async function leastOrderItem({
  db,
  channel,
  from,
  to,
  change,
}: ItemsInput): Promise<Found[]> {
  const [row] = await db
    .select({ amounts: channels.minOrderAmounts })
    .from(channels)
    .where(eq(channels.id, channel.id))
  const amount = row?.amounts?.[from]
  if (!amount || row?.amounts?.[to] !== undefined) return []
  const { value, before, after } = convertWith(change, (next) => next(amount))
  return [
    {
      item: {
        kind: "minOrder",
        id: channel.publicId,
        name: "",
        before,
        after,
        typed: false,
        shared: false,
      },
      write: (guard) =>
        db
          .update(channels)
          .set({ minOrderAmounts: { ...row?.amounts, [to]: value } })
          .where(and(eq(channels.id, channel.id), guard))
          .toSQL(),
    },
  ]
}
