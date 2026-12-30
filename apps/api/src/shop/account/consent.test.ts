import {
  createEmailConfirmSigner,
  createUnsubscribeSigner,
  EMAIL_CONFIRM_TTL_MS,
} from "@openmers/core"
import { afterEach, describe, expect, it } from "vitest"
import { AUTH_SECRET, commerceHarness, NOW, signedIn } from "../checkout/testHarness"

const signer = createUnsubscribeSigner(AUTH_SECRET)

const closers: (() => void)[] = []
afterEach(() => {
  for (const close of closers.splice(0)) close()
})

describe("shop account consent", () => {
  it("reads and changes the session customer's own marketing consent", async () => {
    const h = await commerceHarness(closers)
    expect((await h.client().call("shop/account/consent/get")).status).toBe(401)
    const c = await signedIn(h, "m@example.com")

    expect((await c.call("shop/account/consent/get")).json).toMatchObject({ marketingEmail: false })
    const set = await c.call("shop/account/consent/set", { marketingEmail: true })
    expect(set.status).toBe(200)
    expect(set.res.headers.get("cache-control")).toBe("no-store")
    expect((await c.call("shop/account/consent/get")).json).toMatchObject({ marketingEmail: true })
    expect((await c.call("shop/account/consent/set", { marketingEmail: "yes" })).status).toBe(400)
    expect(h.one<string>("SELECT group_concat(source) FROM consents")).toBe("account")
  })

  it("asks about WhatsApp only where the shop writes there", async () => {
    const h = await commerceHarness(closers)
    const c = await signedIn(h, "w@example.com")
    const get = async () => (await c.call("shop/account/consent/get")).json
    expect(await get()).toEqual({ marketingEmail: false, whatsapp: null, telegram: null })
    h.run(
      `INSERT INTO whatsapp_accounts
        (channel_id, phone_id, account_id, app_id, phone, hears, created_at, updated_at)
       SELECT id, '10001', '10002', '10003', '+90 555 000 00 00', 1, 1, 1 FROM channels`,
    )
    const set = (input: object) => c.call("shop/account/consent/setWhatsapp", input)
    expect((await set({ granted: true })).status).toBe(400)
    expect((await set({ granted: true, phone: "+90 (555) 111-22-33" })).status).toBe(200)
    expect(await get()).toMatchObject({ whatsapp: { granted: true, phone: "+905551112233" } })
    await set({ granted: false })
    expect(await get()).toMatchObject({ whatsapp: { granted: false, phone: "+905551112233" } })
    expect(
      (await h.client().call("shop/account/consent/setWhatsapp", { granted: false })).status,
    ).toBe(401)
  })

  it("turns Telegram off for the session customer only", async () => {
    const h = await commerceHarness(closers)
    expect((await h.client().call("shop/account/consent/stopTelegram")).status).toBe(401)
    const c = await signedIn(h, "t@example.com")
    h.run(
      `INSERT INTO telegram_bots (channel_id, bot_id, username, name, created_at, updated_at)
       SELECT id, '7', 'shop_bot', 'Shop', 1, 1 FROM channels`,
    )
    h.run(
      `INSERT INTO telegram_consents (customer_id, bot_id, chat_id, granted, source, created_at)
       SELECT id, '7', '1001', 1, 'account', 1 FROM customers`,
    )
    expect((await c.call("shop/account/consent/stopTelegram")).status).toBe(200)
    expect(h.one<string>("SELECT group_concat(granted || source) FROM telegram_consents")).toBe(
      "1account,0account",
    )
  })

  it("unsubscribe answers ok for every token and withdraws only a valid one", async () => {
    const h = await commerceHarness(closers)
    const c = await signedIn(h, "u@example.com")
    await c.call("shop/account/consent/set", { marketingEmail: true })
    const anon = h.client()

    for (const token of ["garbage", await signer.sign("nobody@example.com")]) {
      const r = await anon.call("shop/account/consent/unsubscribe", { token })
      expect(r.status).toBe(200)
      expect(r.json).toEqual({ ok: true })
    }
    const token = await signer.sign("u@example.com")
    expect((await anon.call("shop/account/consent/unsubscribe", { token })).json).toEqual({
      ok: true,
    })
    await anon.call("shop/account/consent/unsubscribe", { token })

    expect((await c.call("shop/account/consent/get")).json).toMatchObject({ marketingEmail: false })
    expect(h.one<string>("SELECT group_concat(source, ',') FROM consents")).toBe(
      "account,unsubscribe",
    )
  })

  it("a guest's marketing box counts once the owner of the address confirms it", async () => {
    const h = await commerceHarness(closers)
    const buy = async (email: string, consents: string[], key: string, c = h.client()) => {
      await c.call("shop/cart/addLine", { variant: h.variant, quantity: 1 })
      const r = await c.call(
        "shop/checkout/reserve",
        { paymentMethod: "cod", email, consents },
        { "idempotency-key": key },
      )
      expect(r.status).toBe(200)
    }
    await buy("plain@example.com", ["personalized_notice"], "consent-key-0001")
    await buy("opt-in@example.com", ["marketing_email"], "consent-key-0002")
    // a guest typing a registered customer's e-mail must not opt that customer in
    await signedIn(h, "member@example.com")
    await buy("member@example.com", ["marketing_email"], "consent-key-0003")

    const rows = () =>
      h.sqlite.write
        .prepare(
          `SELECT c.email_normalized AS email, k.status, k.source, k.created_at AS at
         FROM consents k JOIN customers c ON c.id = k.customer_id`,
        )
        .all()
    expect(rows()).toEqual([])
    const asked = h.sqlite.write
      .prepare("SELECT payload ->> 'email' FROM outbox WHERE event = 'email.confirm_requested'")
      .pluck()
      .all()
    expect(asked).toEqual(["opt-in@example.com", "member@example.com"])

    const confirmations = createEmailConfirmSigner(AUTH_SECRET)
    const confirm = async (email: string, issuedAt: number) => {
      const stands = {
        kind: "marketing",
        email,
        channelId: 1,
        issuedAt,
        textVersion: "v1",
      } as const
      const token = await confirmations.sign(stands)
      return (await h.client().call("shop/account/consent/confirm", { token })).json.ok
    }
    expect(await confirm("opt-in@example.com", NOW - EMAIL_CONFIRM_TTL_MS - 1)).toBe(false)
    expect(await confirm("opt-in@example.com", NOW)).toBe(true)
    expect(await confirm("opt-in@example.com", NOW)).toBe(true)
    expect(rows()).toEqual([
      { email: "opt-in@example.com", status: "granted", source: "checkout", at: NOW },
    ])
    // consent withdrawn after the mail went out stays withdrawn
    const token = await signer.sign("opt-in@example.com")
    await h.client().call("shop/account/consent/unsubscribe", { token })
    expect(await confirm("opt-in@example.com", NOW - 1)).toBe(false)
    // a signed-in customer has confirmed the address already
    const member = await signedIn(h, "own@example.com")
    await buy("own@example.com", ["marketing_email"], "consent-key-0004", member)
    expect(rows()).toContainEqual(
      expect.objectContaining({ email: "own@example.com", status: "granted" }),
    )
  })
})
