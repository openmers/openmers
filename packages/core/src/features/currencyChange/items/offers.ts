import { offers } from "@openmers/db"
import { and, eq } from "drizzle-orm"
import { offerAmounts } from "../amounts"
import { convertWith, type Found, type ItemsInput } from "../collect"

/** Sales tools: the amounts they show; the promotions behind them change by themselves. */
export async function offerItems({ db, channel, change, now }: ItemsInput): Promise<Found[]> {
  const rows = await db
    .select({ id: offers.id, publicId: offers.publicId, name: offers.name, config: offers.config })
    .from(offers)
    .where(eq(offers.channelId, channel.id))
  return rows.flatMap((row) => {
    const { value, before, after, any } = convertWith(change, (next) =>
      offerAmounts(row.config, next),
    )
    if (!any) return []
    return {
      item: {
        kind: "offer" as const,
        id: row.publicId,
        name: row.name,
        before,
        after,
        typed: false,
        shared: false,
      },
      write: (guard) =>
        db
          .update(offers)
          .set({ config: value, updatedAt: now })
          .where(and(eq(offers.id, row.id), guard))
          .toSQL(),
    } satisfies Found
  })
}
