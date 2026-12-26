import { describe, expect, it } from "vitest"
import { sqlitePlatform } from "../../__testing__/sqlitePlatform"
import { createDefaultChannel } from "../../channels"
import { companyHarness, NOW } from "../../companies/admin/__testing__/harness"
import { createCompany } from "../../companies/admin/createCompany"
import { addCompanyMember } from "../../companies/admin/members"
import { createNotifyHandlers } from "./index"

async function setup(decision?: { approved: boolean; reason: string | null }) {
  const h = await companyHarness()
  const { conn, ctx } = h
  const platform = sqlitePlatform(conn)
  await createDefaultChannel(
    platform,
    { publicId: "chn_1", code: "main", domain: "shop.test" },
    NOW,
  )
  const { publicId } = await createCompany(ctx, { name: "Acme", status: "approved" })
  const [buyer, boss] = h.customers as [string, string]
  await addCompanyMember(ctx, {
    companyPublicId: publicId,
    customerPublicId: buyer,
    role: "buyer",
  })
  await addCompanyMember(ctx, {
    companyPublicId: publicId,
    customerPublicId: boss,
    role: "approver",
  })
  conn.prepare("UPDATE customers SET locale = 'tr' WHERE public_id = ?").run(boss)
  const approval = {
    companyId: 1,
    requestedAt: NOW,
    lang: "en",
    note: "Soon",
    total: 120_000,
    currency: "USD",
    lines: [{ variant: "var_1", lineKey: "", name: "Mug", sku: "MUG", quantity: 10, amount: 1 }],
    ...(decision ? { decision: { ...decision, at: NOW, by: 2 } } : {}),
  }
  conn
    .prepare(
      `INSERT INTO carts (public_id, channel_id, customer_id, company_id, status, currency, approval,
         expires_at, created_at, updated_at)
       SELECT 'cart_1', (SELECT id FROM channels), cu.id, (SELECT id FROM companies),
         'awaiting_approval', 'USD', ?, 1, 1, 1 FROM customers cu WHERE cu.public_id = ?`,
    )
    .run(JSON.stringify(approval), buyer)
  const run = async (event: "company.approval_requested" | "company.approval_decided") => {
    const handlers = createNotifyHandlers({ urls: { storefrontUrl: "https://shop.test" } })
    const job = {
      id: 1,
      publicId: "evt_1",
      kind: "event" as const,
      topic: event,
      payload: { cart: "cart_1" },
      appInstallationId: null,
      attempts: 0,
    }
    await handlers[event]?.(job, { platform, now: NOW })
    return conn
      .prepare("SELECT payload FROM outbox WHERE kind = 'notify'")
      .pluck()
      .all()
      .map((row) => JSON.parse(String(row)))
  }
  const emailOf = (id: string) =>
    conn.prepare("SELECT email FROM customers WHERE public_id = ?").pluck().get(id)
  return { run, buyer: emailOf(buyer), boss: emailOf(boss) }
}

describe("company approval mails", () => {
  it("asks the approver, not the buyer, in the approver's language", async () => {
    const h = await setup()
    const rows = await h.run("company.approval_requested")
    expect(rows).toHaveLength(1)
    expect(rows[0]).toMatchObject({
      type: "company_approval_requested",
      recipient: h.boss,
      lang: "tr",
      data: { companyName: "Acme", note: "Soon", lines: [{ name: "Mug", quantity: 10 }] },
    })
    expect(rows[0].data.url).toMatch(/\/tr\/account\/company$/)
  })

  it("tells the buyer the answer with its reason", async () => {
    const h = await setup({ approved: false, reason: "Too much" })
    expect(await h.run("company.approval_requested")).toEqual([])
    expect(await h.run("company.approval_decided")).toMatchObject([
      {
        type: "company_approval_decided",
        recipient: h.buyer,
        data: { approved: false, reason: "Too much", total: "$1,200.00" },
      },
    ])
  })
})
