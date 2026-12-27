import { shippingMethodChannels, shippingMethods } from "@openmers/db"
import { and, eq, sql } from "drizzle-orm"
import { BUILT_IN_CALCULATORS } from "../../shipping"
import { checkerAmounts, shippingAmounts } from "../amounts"
import { convertWith, type Found, type ItemsInput } from "../collect"

type Json = Record<string, unknown>

export async function shippingItems({
  db,
  channel,
  from,
  to,
  change,
  now,
}: ItemsInput): Promise<Found[]> {
  const rows = await db
    .select({
      id: shippingMethods.id,
      publicId: shippingMethods.publicId,
      name: shippingMethods.name,
      code: shippingMethods.calculatorCode,
      args: shippingMethods.calculatorArgs,
      checker: shippingMethods.checkerArgs,
      links: sql<number>`(SELECT count(*) FROM "shipping_method_channels" l
        WHERE l."shipping_method_id" = "shipping_methods"."id")`,
    })
    .from(shippingMethodChannels)
    .innerJoin(shippingMethods, eq(shippingMethods.id, shippingMethodChannels.shippingMethodId))
    .where(eq(shippingMethodChannels.channelId, channel.id))
  return rows.flatMap((row) => {
    const { currencies = {}, ...base } = row.args as Json & { currencies?: Record<string, Json> }
    // an app's own calculator answers in the cart's currency by itself
    const known = BUILT_IN_CALCULATORS.has(row.code)
    const { [to]: own, ...others } = currencies
    const fee = convertWith(known ? change : (n) => n, (next) =>
      known ? shippingAmounts(base, next) : base,
    )
    const least = convertWith(change, (next) => checkerAmounts(row.checker ?? {}, next))
    if (!own && !fee.any && !least.any) return []
    const typedAmounts = own
      ? convertWith(
          (n) => n,
          (next) => shippingAmounts(own, next),
        )
      : null
    const feeAfter = typedAmounts ? typedAmounts.after : fee.after
    const args = known
      ? { ...(own ?? fee.value), currencies: { ...others, [from]: base } }
      : row.args
    const checker = row.checker ? least.value : null
    return [
      {
        item: {
          kind: "shipping" as const,
          id: row.publicId,
          name: row.name,
          before: [...fee.before, ...least.before],
          after: feeAfter && least.after ? [...feeAfter, ...least.after] : null,
          typed: Boolean(own) && !least.any,
          shared: row.links > 1,
        },
        write: (guard) =>
          db
            .update(shippingMethods)
            .set({ calculatorArgs: args, checkerArgs: checker, updatedAt: now })
            .where(and(eq(shippingMethods.id, row.id), guard))
            .toSQL(),
      } satisfies Found,
    ]
  })
}
