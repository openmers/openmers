// `company.approval_requested` and `company.approval_decided`: the approvers of the company are asked,
// the buyer gets the answer. An order taken back or changed meanwhile succeeds silently.
import { sql } from "drizzle-orm"
import type { JobHandler } from "../../../jobs/types"
import { formatPrice } from "../../../lib/money"
import { type Platform, sqlStatement } from "../../../platform"
import type { CartApproval } from "../../cart"
import { rolesWithAbility } from "../../companies"
import { toNotificationLang } from "../types"
import type { ApprovalDecidedData, ApprovalRequestedData } from "../types/company_approval"
import { type SiteUrls, shopLink } from "./links"
import { buildNotifyStatements, customerName } from "./shared"

const PAGE = "/account/company"

async function load(p: Pick<Platform, "batch">, cart: unknown) {
  if (typeof cart !== "string") return null
  const [rows = []] = await p.batch([
    sqlStatement(sql`SELECT c."channel_id", c."company_id", c."approval", co."name", ch."default_lang",
        b."email", b."first_name", b."last_name"
      FROM "carts" c JOIN "companies" co ON co."id" = c."company_id"
      JOIN "channels" ch ON ch."id" = c."channel_id"
      JOIN "customers" b ON b."id" = c."customer_id" AND b."state" <> 'anonymized'
      WHERE c."public_id" = ${cart} AND c."status" = 'awaiting_approval'
        AND c."approval" IS NOT NULL`),
  ])
  const row = rows[0]
  if (!row) return null
  const text = (value: unknown) => (value == null ? null : String(value))
  const email = String(row.email).trim()
  return {
    channelId: Number(row.channel_id),
    companyId: Number(row.company_id),
    companyName: String(row.name),
    defaultLang: String(row.default_lang),
    approval: JSON.parse(String(row.approval)) as CartApproval,
    email,
    buyer: customerName({
      email,
      firstName: text(row.first_name),
      lastName: text(row.last_name),
    }),
  }
}

export const createApprovalRequestedHandler =
  (urls: SiteUrls): JobHandler =>
  async (job, ctx) => {
    const p = ctx.platform
    const order = await load(p, job.payload.cart)
    if (!order || order.approval.decision) return
    const roles = JSON.stringify(rolesWithAbility("approve"))
    const [approvers = []] = await p.batch([
      sqlStatement(sql`SELECT DISTINCT cu."email", coalesce(cu."locale", ${order.defaultLang}) AS "lang"
        FROM "company_members" m JOIN "customers" cu ON cu."id" = m."customer_id"
        WHERE m."company_id" = ${order.companyId} AND cu."state" <> 'anonymized'
          AND m."role" IN (SELECT value FROM json_each(${roles}))`),
    ])
    const { approval } = order
    const statements = await Promise.all(
      approvers.map(async (approver) => {
        const lang = String(approver.lang)
        const prefix = lang === order.defaultLang ? "" : `/${lang}`
        const url = await shopLink(p, urls, order.channelId, prefix + PAGE)
        return buildNotifyStatements(p, {
          now: ctx.now,
          sourcePublicId: job.publicId,
          type: "company_approval_requested",
          salesChannelId: order.channelId,
          lang,
          recipient: String(approver.email).trim(),
          data: {
            companyName: order.companyName,
            buyerName: order.buyer,
            ...(approval.note ? { note: approval.note } : {}),
            lines: approval.lines.map(({ name, quantity }) => ({ name, quantity })),
            total: formatPrice(approval.total, approval.currency, toNotificationLang(lang)),
            ...(url ? { url: url.toString() } : {}),
          } satisfies ApprovalRequestedData,
        })
      }),
    )
    if (statements.length > 0) await p.atomic(statements.flat())
  }

export const createApprovalDecidedHandler =
  (urls: SiteUrls): JobHandler =>
  async (job, ctx) => {
    const p = ctx.platform
    const order = await load(p, job.payload.cart)
    const decision = order?.approval.decision
    if (!order || !decision) return
    const { approval } = order
    const prefix = approval.lang === order.defaultLang ? "" : `/${approval.lang}`
    const url = await shopLink(p, urls, order.channelId, prefix + PAGE)
    await p.atomic(
      await buildNotifyStatements(p, {
        now: ctx.now,
        sourcePublicId: job.publicId,
        type: "company_approval_decided",
        salesChannelId: order.channelId,
        lang: approval.lang,
        recipient: order.email,
        data: {
          companyName: order.companyName,
          customerName: order.buyer,
          approved: decision.approved,
          ...(decision.reason ? { reason: decision.reason } : {}),
          total: formatPrice(approval.total, approval.currency, toNotificationLang(approval.lang)),
          ...(url ? { url: url.toString() } : {}),
        } satisfies ApprovalDecidedData,
      }),
    )
  }
