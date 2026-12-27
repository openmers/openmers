import { paymentMethodChannels, paymentMethods } from "@openmers/db"
import { and, eq, sql } from "drizzle-orm"
import { paymentAmounts } from "../amounts"
import { convertWith, type Found, type ItemsInput } from "../collect"

export async function paymentItems({ db, channel, change, now }: ItemsInput): Promise<Found[]> {
  const rows = await db
    .select({
      id: paymentMethods.id,
      code: paymentMethods.code,
      name: paymentMethods.name,
      args: paymentMethods.handlerArgs,
      links: sql<number>`(SELECT count(*) FROM "payment_method_channels" l
        WHERE l."payment_method_id" = "payment_methods"."id")`,
    })
    .from(paymentMethodChannels)
    .innerJoin(paymentMethods, eq(paymentMethods.id, paymentMethodChannels.paymentMethodId))
    .where(eq(paymentMethodChannels.channelId, channel.id))
  return rows.flatMap((row) => {
    const { value, before, after, any } = convertWith(change, (next) =>
      paymentAmounts(row.args ?? {}, next),
    )
    if (!any) return []
    return {
      item: {
        kind: "payment" as const,
        id: row.code,
        name: row.name,
        before,
        after,
        typed: false,
        shared: row.links > 1,
      },
      write: (guard) =>
        db
          .update(paymentMethods)
          .set({ handlerArgs: value, updatedAt: now })
          .where(and(eq(paymentMethods.id, row.id), guard))
          .toSQL(),
    } satisfies Found
  })
}
