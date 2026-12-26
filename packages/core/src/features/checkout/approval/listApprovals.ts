import { sql } from "drizzle-orm"
import { type Platform, sqlStatement } from "../../../platform"
import type { CartApproval } from "../../cart"
import { approverGuardSql } from "./approvalWrites"

const LIMIT = 50

export type ApprovalItem = {
  id: string
  version: number
  company: { id: string; name: string }
  buyer: { name: string | null; email: string }
  approval: CartApproval
  /** The reader asked for it. */
  own: boolean
  /** The reader may answer. */
  canDecide: boolean
}

/** Orders set aside for an answer: the customer's own, and those they may answer. Newest first. */
export async function listApprovals(
  p: Pick<Platform, "batch">,
  input: { customerId: number; channelId: number },
): Promise<ApprovalItem[]> {
  const { customerId, channelId } = input
  const [rows = []] = await p.batch([
    sqlStatement(sql`SELECT "carts"."public_id", "carts"."version", "carts"."approval",
        "carts"."customer_id", co."public_id" AS "company", co."name" AS "company_name",
        b."email", b."first_name", b."last_name", ${approverGuardSql(customerId)} AS "approver"
      FROM "carts"
      JOIN "companies" co ON co."id" = "carts"."company_id"
      JOIN "customers" b ON b."id" = "carts"."customer_id"
      WHERE "carts"."status" = 'awaiting_approval' AND "carts"."approval" IS NOT NULL
        AND "carts"."channel_id" = ${channelId}
        AND ("carts"."customer_id" = ${customerId}
          OR ("carts"."company_id" IN (SELECT "company_id" FROM "company_members"
              WHERE "customer_id" = ${customerId})
            AND json_extract("carts"."approval", '$.decision') IS NULL
            AND ${approverGuardSql(customerId)}))
      ORDER BY "carts"."updated_at" DESC, "carts"."id" DESC LIMIT ${LIMIT}`),
  ])
  return rows.map((row) => {
    const approval = JSON.parse(String(row.approval)) as CartApproval
    const name = [row.first_name, row.last_name].filter(Boolean).join(" ")
    return {
      id: String(row.public_id),
      version: Number(row.version),
      company: { id: String(row.company), name: String(row.company_name) },
      buyer: { name: name || null, email: String(row.email) },
      approval,
      own: Number(row.customer_id) === customerId,
      canDecide: Number(row.approver) === 1 && approval.decision === undefined,
    }
  })
}
