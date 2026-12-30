import { customerChannels, customerConsentState, customers } from "@openmers/db"
import { and, asc, eq, exists, gt, isNull, or, type SQL, sql } from "drizzle-orm"
import { agreedByPhone, consentPhone } from "../customers"
import type { MessageChannel } from "../messages"
import { type Audience, groupCondition } from "./audience"
import type { EmailCampaignPlatform } from "./types"

export const RECIPIENT_SAMPLE_LIMIT = 10

type P = Pick<EmailCampaignPlatform, "db">

const agreedToMail = (p: P) =>
  and(
    isNull(customers.emailBouncedAt),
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
  )

/**
 * Single source of truth for whom marketing may reach: active, unmerged customers of the shop who
 * agreed to one of the ways. Preview, queueing and the send itself all use it.
 */
export function reachable(
  p: P,
  channelId: number,
  extra?: SQL,
  ways: readonly MessageChannel[] = ["email"],
): SQL | undefined {
  return and(
    eq(customers.state, "active"),
    isNull(customers.mergedInto),
    isNull(customers.deletionRequestedAt),
    or(...ways.map((way) => (way === "email" ? agreedToMail(p) : agreedByPhone(way)))),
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

const columns = (channel: MessageChannel = "email") => ({
  id: customers.id,
  publicId: customers.publicId,
  email: customers.email,
  locale: customers.locale,
  firstName: customers.firstName,
  phone: channel === "email" ? sql<null>`NULL` : consentPhone(channel),
})
const waysOf = ({ channel = "email" }: Audience) => [channel]

export async function countCampaignRecipients(p: P, audience: Audience): Promise<number> {
  const [row] = await p.db
    .select({ count: sql<number>`count(*)` })
    .from(customers)
    .where(reachable(p, audience.channelId, await groupCondition(p, audience), waysOf(audience)))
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
    .select(columns(audience.channel))
    .from(customers)
    .where(reachable(p, audience.channelId, and(gt(customers.id, after), group), waysOf(audience)))
    .orderBy(asc(customers.id))
    .limit(limit)
}

/** The customer, when a campaign may still be sent to them. */
export async function campaignRecipient(p: P, audience: Audience, customerPublicId: string) {
  const group = await groupCondition(p, audience)
  const [row] = await p.db
    .select(columns(audience.channel))
    .from(customers)
    .where(
      reachable(
        p,
        audience.channelId,
        and(eq(customers.publicId, customerPublicId), group),
        waysOf(audience),
      ),
    )
    .limit(1)
  return row
}
