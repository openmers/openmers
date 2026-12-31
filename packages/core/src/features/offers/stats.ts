import { AFTER_STEPS, type OfferEvent } from "@openmers/contract"
import { offerAnswers, offerStats, offers } from "@openmers/db"
import { and, count, eq, gte, inArray, sql, sum } from "drizzle-orm"
import { type Db, inChunks, type Platform } from "../../platform"
import type { OfferStatsView } from "./types"

const DAY_MS = 86_400_000
const dayOf = (time: number) => new Date(time).toISOString().slice(0, 10)

export const NO_STATS: OfferStatsView = { views: 0, clicks: 0, closes: 0, signups: 0 }
const FIELD = { view: "views", click: "clicks", close: "closes", signup: "signups" } as const

/** Counts of the last 30 days, by the row id of the offer. */
export async function statsOf(
  db: Db,
  ids: number[],
  now: number,
): Promise<Map<number, OfferStatsView>> {
  const since = dayOf(now - 29 * DAY_MS)
  const rows = await inChunks(ids, (chunk) =>
    db
      .select({
        id: offerStats.offerId,
        event: offerStats.event,
        count: sum(offerStats.count).mapWith(Number),
      })
      .from(offerStats)
      .where(and(inArray(offerStats.offerId, chunk), gte(offerStats.day, since)))
      .groupBy(offerStats.offerId, offerStats.event),
  )
  const found = new Map<number, OfferStatsView>()
  for (const { id, event, count } of rows) {
    const field = FIELD[event as keyof typeof FIELD]
    if (field) found.set(id, { ...(found.get(id) ?? NO_STATS), [field]: count })
  }
  return found
}

/** What buyers said to each offer of one in the last 30 days, by its place. */
export async function answersOf(db: Db, offerId: number, now: number) {
  const rows = await db
    .select({
      step: offerAnswers.step,
      accepted: sum(offerAnswers.accepted).mapWith(Number),
      all: count(),
    })
    .from(offerAnswers)
    .where(and(eq(offerAnswers.offerId, offerId), gte(offerAnswers.createdAt, now - 30 * DAY_MS)))
    .groupBy(offerAnswers.step)
  const found = new Map(rows.map((row) => [row.step, row]))
  return Array.from({ length: AFTER_STEPS }, (_, step) => {
    const { accepted = 0, all = 0 } = found.get(step) ?? {}
    return { accepted, declined: all - accepted }
  })
}

/** One more of `event` today. */
export const countEvent = (db: Db, offerId: number, event: keyof typeof FIELD, now: number) =>
  db
    .insert(offerStats)
    .values({ offerId, day: dayOf(now), event, count: 1 })
    .onConflictDoUpdate({
      target: [offerStats.offerId, offerStats.day, offerStats.event],
      set: { count: sql`${offerStats.count} + 1` },
    })
    .toSQL()

/** Counts one event of an offer that is live; anything else is left out. */
export async function recordOfferEvent(
  p: Pick<Platform, "db" | "atomic">,
  input: { channelId: number; publicId: string; event: OfferEvent },
  now: number,
): Promise<void> {
  const [offer] = await p.db
    .select({ id: offers.id })
    .from(offers)
    .where(
      and(
        eq(offers.publicId, input.publicId),
        eq(offers.channelId, input.channelId),
        eq(offers.state, "active"),
      ),
    )
  if (!offer) return
  await p.atomic([countEvent(p.db, offer.id, input.event, now)])
}
