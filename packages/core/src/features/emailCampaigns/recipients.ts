import { customerChannels, customerConsentState, customers } from "@openmers/db"
import { and, asc, eq, exists, gt, isNull, type SQL, sql } from "drizzle-orm"
import { type Audience, groupCondition } from "./audience"
import type { EmailCampaignPlatform } from "./types"

export const RECIPIENT_SAMPLE_LIMIT = 10

type P = Pick<EmailCampaignPlatform, "db">

/**
 * Single source of truth for campaign recipients: active, non-bounced, unmerged customers of the
 * shop with granted marketing email consent. Preview, queueing and the send itself all use it.
 */
export function reachable(p: P, channelId: number, extra?: SQL): SQL | undefined {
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
  firstName: customers.firstName,
}

export async function countCampaignRecipients(p: P, audience: Audience): Promise<number> {
  const [row] = await p.db
    .select({ count: sql<number>`count(*)` })
    .from(customers)
    .where(reachable(p, audience.channelId, await groupCondition(p, audience)))
  return Number(row?.count ?? 0)
}

/** The next recipients after customer `after`, in id order. */
export async function campaignRecipientsAfter(
  p: P,
  audience: Audience,
  after: number,
  limit: number,
) {
  const group = await groupCondition(p, audience)
  return p.db
    .select(columns)
    .from(customers)
    .where(reachable(p, audience.channelId, and(gt(customers.id, after), group)))
    .orderBy(asc(customers.id))
    .limit(limit)
}

/** The customer, when a campaign may still be sent to them. */
export async function campaignRecipient(p: P, audience: Audience, customerPublicId: string) {
  const group = await groupCondition(p, audience)
  const [row] = await p.db
    .select(columns)
    .from(customers)
    .where(reachable(p, audience.channelId, and(eq(customers.publicId, customerPublicId), group)))
    .limit(1)
  return row
}
