import { customerChannels, customerConsentState, customers } from "@openmers/db"
import { and, asc, eq, exists, gt, isNull, type SQL, sql } from "drizzle-orm"
import type { EmailCampaignPlatform } from "./types"

export const RECIPIENT_SAMPLE_LIMIT = 10

type P = Pick<EmailCampaignPlatform, "db">

/**
 * Single source of truth for campaign recipients: active, non-bounced, unmerged customers of the
 * shop with granted marketing email consent. Preview, queueing and the send itself all use it.
 */
function reachable(p: P, channelId: number, extra?: SQL): SQL | undefined {
  return and(
    eq(customers.state, "active"),
    isNull(customers.emailBouncedAt),
    isNull(customers.mergedInto),
    isNull(customers.deletionRequestedAt),
    sql`trim(${customers.email}) <> ''`,
    exists(
      p.db
        .select({ one: sql`1` })
        .from(customerConsentState)
        .where(
          and(
            eq(customerConsentState.customerId, customers.id),
            eq(customerConsentState.channel, "email"),
            eq(customerConsentState.purpose, "marketing"),
            eq(customerConsentState.status, "granted"),
          ),
        ),
    ),
    exists(
      p.db
        .select({ one: sql`1` })
        .from(customerChannels)
        .where(
          and(
            eq(customerChannels.customerId, customers.id),
            eq(customerChannels.channelId, channelId),
          ),
        ),
    ),
    extra,
  )
}

const columns = {
  id: customers.id,
  publicId: customers.publicId,
  email: customers.email,
  locale: customers.locale,
}

export async function countCampaignRecipients(p: P, channelId: number): Promise<number> {
  const [row] = await p.db
    .select({ count: sql<number>`count(*)` })
    .from(customers)
    .where(reachable(p, channelId))
  return Number(row?.count ?? 0)
}

/** The next recipients after customer `after`, in id order. */
export function campaignRecipientsAfter(p: P, channelId: number, after: number, limit: number) {
  return p.db
    .select(columns)
    .from(customers)
    .where(reachable(p, channelId, gt(customers.id, after)))
    .orderBy(asc(customers.id))
    .limit(limit)
}

/** The customer, when a campaign may still be sent to them. */
export async function campaignRecipient(p: P, channelId: number, customerPublicId: string) {
  const [row] = await p.db
    .select(columns)
    .from(customers)
    .where(reachable(p, channelId, eq(customers.publicId, customerPublicId)))
    .limit(1)
  return row
}
