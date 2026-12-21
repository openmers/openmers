import { customerConsentState, customers } from "@openmers/db"
import { and, eq, isNull, sql } from "drizzle-orm"
import type { EmailCampaignPlatform } from "./types"

export const RECIPIENT_SAMPLE_LIMIT = 10

/**
 * Single source of truth for campaign recipients: active, non-bounced, unmerged customers with
 * granted marketing email consent, ordered by id. Shared by preview and queueing so counts agree.
 */
export async function listCampaignRecipientEmails(
  p: Pick<EmailCampaignPlatform, "db">,
): Promise<string[]> {
  const rows = await p.db
    .select({ email: customers.email })
    .from(customers)
    .innerJoin(customerConsentState, eq(customerConsentState.customerId, customers.id))
    .where(
      and(
        eq(customers.state, "active"),
        isNull(customers.emailBouncedAt),
        isNull(customers.mergedInto),
        isNull(customers.deletionRequestedAt),
        sql`trim(${customers.email}) <> ''`,
        eq(customerConsentState.channel, "email"),
        eq(customerConsentState.purpose, "marketing"),
        eq(customerConsentState.status, "granted"),
      ),
    )
    .orderBy(customers.id)
  return rows.map((row) => row.email)
}
