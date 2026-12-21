import { describeOnTargets } from "@openmers/test-utils"
import { expect, it } from "vitest"
import { createUnsubscribeSigner, recordConsent, unsubscribe } from "../../customers"
import {
  base,
  enqueueOrderPlaced,
  eventJob,
  handlerFor,
  NOW,
  notifyJob,
  one,
  run,
} from "../__testing__/notifyHarness"
import type { EmailMessage } from "../ports/email"
import { createNotifyHandlers } from "./index"
import { buildNotifyStatements } from "./shared"

const signer = createUnsubscribeSigner("test-auth-secret-0123456789abcdef0123")

function setup(getDb: Parameters<typeof base>[0], options: { domain?: boolean } = {}) {
  const ctx = base(getDb)
  if (options.domain !== false) {
    run(
      ctx.db,
      `INSERT INTO channel_domains (channel_id, domain, is_primary, created_at, updated_at)
       VALUES (?, 'shop.example', 1, ?, ?)`,
      ctx.s.channel,
      NOW,
      NOW,
    )
  }
  const sent: EmailMessage[] = []
  const email = {
    send: async (message: EmailMessage) => {
      sent.push(message)
      return { providerId: "prv_1" }
    },
  }
  return { ...ctx, sent, email, customerId: one<number>(ctx.db, "SELECT id FROM customers") }
}

/** Marketing mail needs a granted consent; the seed customer is c1@example.com. */
async function setConsent(t: ReturnType<typeof setup>, granted: boolean) {
  const ctx = { platform: t.platform, now: NOW, requestId: "req-1" }
  await recordConsent(ctx, { customerId: t.customerId, granted, source: "checkout" })
}

async function sendCartReminder(
  t: ReturnType<typeof setup>,
  handlers: ReturnType<typeof createNotifyHandlers>,
  beforeDelivery?: () => Promise<void>,
) {
  const { platform, db, s } = t
  await platform.atomic(
    await buildNotifyStatements(platform, {
      now: NOW,
      sourcePublicId: "job_cart",
      type: "cart_reminder",
      salesChannelId: s.channel,
      lang: "en",
      recipient: "c1@example.com",
      data: { customerName: "C", lines: [{ name: "Mug", quantity: 1 }] },
    }),
  )
  await beforeDelivery?.()
  await handlerFor(handlers, "notify.send")(notifyJob(db), { platform, now: NOW })
}

const consentRows = (db: ReturnType<typeof setup>["db"]) =>
  db.prepare("SELECT status, source FROM consents ORDER BY id").all()

describeOnTargets("marketing unsubscribe footer", (getDb) => {
  it("a marketing mail carries a signed footer link and one-click headers that unsubscribe", async () => {
    const t = setup(getDb)
    await setConsent(t, true)
    await sendCartReminder(t, createNotifyHandlers({ email: t.email, unsubscribe: signer }))
    const message = t.sent[0]
    const link = /https:\/\/shop\.example\/unsubscribe\?token=([A-Za-z0-9_.-]+)/.exec(
      message?.text ?? "",
    )
    expect(link).not.toBeNull()
    expect(message?.text).not.toContain("c1@example.com")
    expect(message?.html).toContain(`href="${link?.[0]}"`)
    expect(message?.headers).toEqual({
      "List-Unsubscribe": `<${link?.[0]}>`,
      "List-Unsubscribe-Post": "List-Unsubscribe=One-Click",
    })
    const token = link?.[1] ?? ""
    expect(await signer.verify(token)).toBe("c1@example.com")
    // the token is signed at send time and never stored
    const dump = JSON.stringify([
      t.db.prepare("SELECT payload FROM outbox").all(),
      t.db.prepare("SELECT * FROM notification_log").all(),
    ])
    expect(dump).not.toContain(token)

    const ctx = { platform: t.platform, now: NOW, requestId: "req-1" }
    const [payload = "", sig = ""] = token.split(".")
    await unsubscribe(ctx, signer, `${payload}A.${sig}`)
    expect(consentRows(t.db)).toEqual([{ status: "granted", source: "checkout" }])
    await unsubscribe(ctx, signer, token)
    await unsubscribe(ctx, signer, token)
    expect(consentRows(t.db)).toEqual([
      { status: "granted", source: "checkout" },
      { status: "withdrawn", source: "unsubscribe" },
    ])
  })

  it("consent withdrawn after enqueue stops the mail without a retry", async () => {
    const t = setup(getDb)
    await setConsent(t, true)
    // resolving (no throw) means the outbox marks the row done instead of retrying it
    await sendCartReminder(t, createNotifyHandlers({ email: t.email, unsubscribe: signer }), () =>
      setConsent(t, false),
    )
    expect(t.sent).toHaveLength(0)
    expect(t.db.prepare("SELECT status FROM notification_log").all()).toEqual([])
  })

  it("a marketing mail is not sent without any recorded consent", async () => {
    const t = setup(getDb)
    await sendCartReminder(t, createNotifyHandlers({ email: t.email, unsubscribe: signer }))
    expect(t.sent).toHaveLength(0)
  })

  it("a marketing mail is not sent without a signer", async () => {
    const noSigner = setup(getDb)
    await setConsent(noSigner, true)
    await sendCartReminder(noSigner, createNotifyHandlers({ email: noSigner.email }))
    expect(noSigner.sent).toHaveLength(0)
  })

  it("a marketing mail is not sent without a primary domain", async () => {
    const noDomain = setup(getDb, { domain: false })
    await setConsent(noDomain, true)
    await sendCartReminder(
      noDomain,
      createNotifyHandlers({ email: noDomain.email, unsubscribe: signer }),
    )
    expect(noDomain.sent).toHaveLength(0)
  })

  it("a transactional mail has neither the footer nor the headers", async () => {
    const t = setup(getDb)
    const handlers = createNotifyHandlers({ email: t.email, unsubscribe: signer })
    await enqueueOrderPlaced(t.platform, "evt_placed", t.orderPublicId)
    await handlerFor(handlers, "order.placed")(eventJob(t.db, "order.placed"), {
      platform: t.platform,
      now: NOW,
    })
    await handlerFor(handlers, "notify.send")(notifyJob(t.db), { platform: t.platform, now: NOW })
    expect(t.sent).toHaveLength(1)
    expect(t.sent[0]?.headers).toBeUndefined()
    expect(t.sent[0]?.text).not.toContain("/unsubscribe")
  })
})
