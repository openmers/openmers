import { channels, customerChannels, customers } from "@openmers/db"
import { and, asc, desc, gt, isNull, lte, sql } from "drizzle-orm"
import type { Platform } from "../../../platform"
import { anonymizeCustomer } from "../admin/anonymizeCustomer"
import type { ReservationReleaser } from "../admin/anonymizeReservations"
import { CustomerError } from "../types"
import { DELETION_WAIT_MS } from "./requestDeletion"

export type RetentionSweepInput = {
  now: number
  /** Rows read per page; the sweep keeps paging until no due customer is left. */
  pageSize?: number
  /** Checkout's release write, so reservations whose hold ran out are released. */
  releaseReservation?: ReservationReleaser
}

/** Accounts from before sign-ups were linked to a shop have no link, and erasure looks one up. */
async function linkToDefaultChannel(p: Platform, customerId: number, now: number) {
  const [channel] = await p.db
    .select({ id: channels.id })
    .from(channels)
    .orderBy(desc(channels.isDefault), asc(channels.id))
    .limit(1)
  if (!channel) throw new Error("no channel")
  await p.db
    .insert(customerChannels)
    .values({ customerId, channelId: channel.id, createdAt: now })
    .onConflictDoNothing()
  return channel.id
}

/**
 * Anonymizes every customer whose deletion request is older than `DELETION_WAIT_MS` and who has no
 * legal hold, one customer at a time through `anonymizeCustomer` (system actor, so each erasure
 * writes its own audit row). Paged by id; a failing customer is logged and skipped, never failing
 * the whole sweep. Returns the number of customers anonymized.
 */
export async function retentionSweep(
  platform: Platform,
  input: RetentionSweepInput,
): Promise<number> {
  const pageSize = input.pageSize ?? 50
  const cutoff = input.now - DELETION_WAIT_MS
  let cursor = 0
  let anonymized = 0
  for (;;) {
    const page = await platform.db
      .select({
        id: customers.id,
        publicId: customers.publicId,
        // anonymizeCustomer is channel-scoped; any linked channel identifies the same row
        channelId: sql<number | null>`(SELECT MIN(${customerChannels.channelId})
          FROM ${customerChannels} WHERE ${customerChannels.customerId} = ${customers.id})`,
      })
      .from(customers)
      .where(
        and(
          gt(customers.id, cursor),
          lte(customers.deletionRequestedAt, cutoff),
          sql`${customers.legalHold} = 0`,
          sql`${customers.state} <> 'anonymized'`,
          isNull(customers.mergedInto),
        ),
      )
      .orderBy(asc(customers.id))
      .limit(pageSize)
    for (const row of page) {
      try {
        const channelId = row.channelId ?? (await linkToDefaultChannel(platform, row.id, input.now))
        const { changed } = await anonymizeCustomer(platform, {
          customerPublicId: row.publicId,
          channelId,
          now: input.now,
          releaseReservation: input.releaseReservation,
        })
        if (changed) anonymized += 1
      } catch (error) {
        // Open orders/returns or a payment in progress leave the request in place for the next sweep.
        if (error instanceof CustomerError && error.code === "ANONYMIZE_BLOCKED") {
          const data = error.data ?? {}
          console.warn(
            `[customers.retention_sweep] skipped: open_orders=${data.openOrders ?? 0} open_returns=${data.openReturns ?? 0} pending_payments=${data.pendingPayments ?? 0}`,
          )
          continue
        }
        const reason = error instanceof Error ? error.message : String(error)
        console.warn(`[customers.retention_sweep] skipped customer ${row.id}: ${reason}`)
      }
    }
    if (page.length < pageSize) return anonymized
    cursor = page[page.length - 1]?.id ?? cursor
  }
}
