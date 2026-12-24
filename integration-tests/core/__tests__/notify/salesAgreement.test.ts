import { createNotifyHandlers, ensureAgreement } from "@openmers/core"
import { describeOnTargets } from "@openmers/test-utils"
import { expect, it } from "vitest"
import {
  fakeEmail,
  jobFromRow,
  NOW,
  need,
  outboxRows,
  type SentMessages,
  seedOrderPlaced,
} from "./helpers"

describeOnTargets("sales agreement of an order", (getDb) => {
  const PAGE = "pg_0000000001"

  /** A paid order placed under version 3 of the shop's distance sales page. */
  const seed = async () => {
    const seeded = await seedOrderPlaced(getDb())
    const db = getDb()
    const pageId = db
      .prepare(
        `INSERT INTO pages (public_id, status, published_at, version, created_at, updated_at)
         VALUES (?, 'published', ?, 3, ?, ?)`,
      )
      .run(PAGE, NOW, NOW, NOW).lastInsertRowid
    db.prepare(
      `INSERT INTO page_translations (page_id, lang, title, slug, body_md, created_at, updated_at)
       VALUES (?, 'en', 'Sales', 'sales', ?, ?, ?)`,
    ).run(pageId, "## Withdrawal\n\n14 days <script>x</script>", NOW, NOW)
    db.prepare("UPDATE orders SET legal_snapshot = ? WHERE public_id = ?").run(
      JSON.stringify({ legalPages: { "distance-sales": { pageId: PAGE, version: 3 } } }),
      seeded.orderPublicId,
    )
    const ctx = { platform: seeded.s.p, now: NOW }
    return { ...seeded, ctx, agreement: () => ensureAgreement(ctx, seeded.orderPublicId) }
  }
  const editPage = () =>
    getDb().exec("UPDATE pages SET version = 4; UPDATE page_translations SET body_md = 'NEW TEXT'")

  it("names the order, its lines and the accepted text, and never changes afterwards", async () => {
    const t = await seed()
    const [first, second] = await Promise.all([t.agreement(), t.agreement()])
    expect(first).toEqual(second)
    expect(first?.html).toContain("<h2>Withdrawal</h2>")
    expect(first?.html).not.toContain("<script>")
    const number = getDb().prepare("SELECT number FROM orders").pluck().get()
    expect(first?.html).toContain(`#${number}`)
    const line = getDb().prepare("SELECT name FROM order_lines").pluck().get()
    expect(first?.html).toContain(String(line))

    editPage()
    expect(await t.agreement()).toEqual(first)
    expect(getDb().prepare("SELECT count(*) FROM order_agreements").pluck().get()).toBe(1)
  })

  it("starts with the pre-contract information the buyer accepted", async () => {
    const t = await seed()
    const db = getDb()
    db.exec(`INSERT INTO pages (public_id, status, published_at, version, created_at, updated_at)
      VALUES ('pg_0000000002', 'published', 1, 0, 1, 1);
      INSERT INTO page_translations (page_id, lang, title, slug, body_md, created_at, updated_at)
      SELECT id, 'en', 'Before', 'before', 'What you should know', 1, 1 FROM pages
      WHERE public_id = 'pg_0000000002'`)
    db.prepare("UPDATE orders SET legal_snapshot = ?").run(
      JSON.stringify({
        legalPages: {
          "distance-sales": { pageId: PAGE, version: 3 },
          "pre-information": { pageId: "pg_0000000002", version: 0 },
        },
      }),
    )
    const html = (await t.agreement())?.html ?? ""
    expect(html.indexOf("What you should know")).toBeGreaterThan(0)
    expect(html.indexOf("What you should know")).toBeLessThan(html.indexOf("Withdrawal"))
  })

  it("fills the variables with this order and never reads a buyer's name as markup", async () => {
    const t = await seed()
    const db = getDb()
    db.prepare("UPDATE page_translations SET body_md = ?").run(
      "**Buyer:** {{buyer_name}}  \n**No:** {{order_number}}  \n**Phone:** {{phone}}\n\n{{order_items}} {{seller}}",
    )
    db.prepare("UPDATE orders SET billing_address = ?").run(
      JSON.stringify({ firstName: "[Eve](https://x.test)", lastName: "<b>" }),
    )
    const html = (await t.agreement())?.html ?? ""
    const number = db.prepare("SELECT number FROM orders").pluck().get()
    expect(html).toContain("<strong>Buyer:</strong> [Eve](https://x.test) &lt;b&gt;<br>")
    expect(html).toContain(`<strong>No:</strong> ${number}`)
    expect(html).not.toContain("Phone:")
    expect(html).not.toContain("{{")
  })

  it("does not pass a later text off as the accepted one", async () => {
    const t = await seed()
    editPage()
    expect(await t.agreement()).toBeNull()
  })

  it("comes with the order confirmation, and only when the shop has one", async () => {
    const run = async (
      event: ReturnType<typeof jobFromRow>,
      ctx: Awaited<ReturnType<typeof seed>>["ctx"],
    ) => {
      const sent: SentMessages = []
      const handlers = createNotifyHandlers({ email: fakeEmail(sent), from: "shop@example.test" })
      await need(handlers["order.placed"], "order.placed")(event, ctx)
      for (const row of outboxRows(getDb(), "notify.send")) {
        await need(handlers["notify.send"], "notify.send")(jobFromRow(row), ctx)
      }
      return need(
        sent.find((mail) => !/new order/i.test(mail.subject)),
        "confirmation",
      )
    }
    const t = await seed()
    const mail = await run(t.event, t.ctx)
    expect(mail.html).toContain("<h2>Withdrawal</h2>")
    expect(mail.text).toContain("14 days")
    expect(mail.text).not.toContain("<td")
  })

  it("leaves the confirmation of a shop without the page as it was", async () => {
    const seeded = await seedOrderPlaced(getDb())
    const ctx = { platform: seeded.s.p, now: NOW }
    expect(await ensureAgreement(ctx, seeded.orderPublicId)).toBeNull()
    expect(getDb().prepare("SELECT count(*) FROM order_agreements").pluck().get()).toBe(0)
  })
})
