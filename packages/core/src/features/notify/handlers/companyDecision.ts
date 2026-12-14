// `company.approved` and `company.rejected` fan-out: each admin member of the company gets one
// `notify` row. The event carries only the company id; the current name and members are read here.
import { companies, companyMembers, customers } from "@openmers/db"
import { and, eq, ne } from "drizzle-orm"
import type { JobHandler } from "../../../jobs/types"
import type { Platform } from "../../../platform"
import { buildNotifyStatements } from "./shared"

export type CompanyDecisionType = "company_approved" | "company_rejected"

async function loadRecipients(
  p: Pick<Platform, "db">,
  companyPublicId: string,
): Promise<{ companyName: string; emails: string[] } | null> {
  const [company] = await p.db
    .select({ id: companies.id, name: companies.name })
    .from(companies)
    .where(eq(companies.publicId, companyPublicId))
    .limit(1)
  if (!company) return null
  const rows = await p.db
    .select({ email: customers.email })
    .from(companyMembers)
    .innerJoin(customers, eq(customers.id, companyMembers.customerId))
    .where(
      and(
        eq(companyMembers.companyId, company.id),
        eq(companyMembers.role, "admin"),
        ne(customers.state, "anonymized"),
      ),
    )
  const emails = [...new Set(rows.map((row) => row.email.trim()).filter((email) => email !== ""))]
  return { companyName: company.name, emails }
}

export function companyDecisionHandler(type: CompanyDecisionType): JobHandler {
  return async (job, ctx) => {
    const companyPublicId = job.payload.company
    if (typeof companyPublicId !== "string" || companyPublicId.length === 0) return
    const p = ctx.platform
    const loaded = await loadRecipients(p, companyPublicId)
    if (!loaded || loaded.emails.length === 0) return
    const statements = (
      await Promise.all(
        loaded.emails.map((recipient) =>
          buildNotifyStatements(p, {
            now: ctx.now,
            sourcePublicId: job.publicId,
            type,
            salesChannelId: null,
            lang: "en",
            recipient,
            data: { companyName: loaded.companyName },
          }),
        ),
      )
    ).flat()
    if (statements.length > 0) await p.atomic(statements)
  }
}

export const companyApprovedHandler = companyDecisionHandler("company_approved")
export const companyRejectedHandler = companyDecisionHandler("company_rejected")
