import { customerChannels, customers } from "@openmers/db"
import { type SQL, sql } from "drizzle-orm"
import { type Platform, sqlStatement } from "../../../../platform"
import type { AdminCustomerSummary } from "../../admin/listCustomers"
import { CustomerError } from "../../types"
import { compileRule } from "./compileRule"
import { validateRule } from "./ruleSchema"

export type PreviewRuleInput = {
  /** Untrusted rule JSON; validated here so the API and the agent share one check. */
  rule: unknown
  channelId: number
  now: number
  /** Extra condition on `customers` (the admin's record policy); omitted means none. */
  scoped?: SQL
}

export const PREVIEW_SAMPLE_SIZE = 10

export type PreviewRuleResult = { count: number; sample: AdminCustomerSummary[] }

/**
 * Read-only smart-group preview: customers of the channel that the rule matches, counted plus a
 * newest-first sample. Same compiler as evaluation, so the preview equals the eventual membership.
 */
export async function previewRule(
  p: Pick<Platform, "batch">,
  input: PreviewRuleInput,
): Promise<PreviewRuleResult> {
  const checked = validateRule(input.rule)
  if (!checked.ok) {
    throw new CustomerError("INVALID_INPUT", "invalid rule", { errors: checked.errors })
  }
  const where = [
    // Only customers linked to the request channel; a channel-bound admin never sees others.
    sql`EXISTS (SELECT 1 FROM ${customerChannels}
      WHERE ${customerChannels.customerId} = ${customers.id}
        AND ${customerChannels.channelId} = ${input.channelId})`,
    compileRule(checked.rule, { now: input.now, channelId: input.channelId }),
  ]
  if (input.scoped) where.push(input.scoped)
  const filters = sql.join(where, sql` AND `)
  const [countRows = [], rows = []] = await p.batch([
    sqlStatement(sql`SELECT count(*) AS n FROM ${customers} WHERE ${filters}`),
    sqlStatement(sql`SELECT ${customers.publicId}, ${customers.email}, ${customers.firstName},
        ${customers.lastName}, ${customers.phone}, ${customers.state}, ${customers.createdAt}
      FROM ${customers} WHERE ${filters}
      ORDER BY ${customers.createdAt} DESC, ${customers.id} DESC LIMIT ${PREVIEW_SAMPLE_SIZE}`),
  ])
  return {
    count: Number(countRows[0]?.n ?? 0),
    sample: rows.map((r) => ({
      publicId: String(r.public_id),
      email: String(r.email),
      firstName: r.first_name === null ? null : String(r.first_name),
      lastName: r.last_name === null ? null : String(r.last_name),
      phone: r.phone === null ? null : String(r.phone),
      state: String(r.state),
      createdAt: Number(r.created_at),
    })),
  }
}
