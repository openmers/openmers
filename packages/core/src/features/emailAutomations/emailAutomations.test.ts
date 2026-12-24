import { describeOnTargets } from "@openmers/test-utils"
import { expect, it } from "vitest"
import { ANONYMOUS_ACTOR } from "../../ctx"
import { runOutboxOnce } from "../../jobs"
import { campaignSetup } from "../emailCampaigns/__testing__/campaignSetup"
import { NOW, one, run } from "../notify/__testing__/notifyHarness"
import {
  createAutomationHandlers,
  listAutomations,
  runEmailAutomations,
  type UpdateAutomationInput,
  updateAutomation,
} from "./index"

const HOUR = 3_600_000
const DAY = 24 * HOUR

async function setup(getDb: Parameters<typeof campaignSetup>[0], customers = 2) {
  const t = await campaignSetup(getDb, customers)
  const channelId = t.ref.channelId
  const save = (input: UpdateAutomationInput, now = NOW, delivery = t.delivery) =>
    updateAutomation(
      { platform: t.platform, channelId, now, delivery, actor: ANONYMOUS_ACTOR },
      input,
    )
  const handlers = createAutomationHandlers(t.delivery)
  /** One maintenance run and the mails it hands out; returns who was mailed. */
  const at = async (now: number) => {
    const before = t.sent.length
    await runEmailAutomations(t.platform, now)
    while ((await runOutboxOnce(t.platform, handlers, { now, limit: 200 })).claimed > 0);
    return t.sent.slice(before).map((mail) => mail.to)
  }
  let orders = 0
  const order = (customer: number, placedAt: number, state = "placed") => {
    orders += 1
    const reservation = run(
      t.db,
      `INSERT INTO checkout_reservations (public_id, cart_id, channel_id, snapshot,
         payment_method_id, status, expires_at, created_at, updated_at)
       VALUES (?, 0, ?, '{}', (SELECT min(id) FROM payment_methods), 'settled', 1, 1, 1)`,
      `rsv_auto${orders}`,
      channelId,
    )
    run(
      t.db,
      `INSERT INTO orders (public_id, number, channel_id, customer_id, reservation_id, currency,
         subtotal_net, tax_total, total_gross, discount_total, shipping_total, state,
         payment_status, lang, placed_at, updated_at)
       SELECT ?, ?, ?, id, ?, 'USD', 10, 0, 10, 0, 0, ?, 'paid', 'en', ?, 1
       FROM customers WHERE public_id = ?`,
      `ord_auto${orders}`,
      `A-${orders}`,
      channelId,
      reservation,
      state,
      placedAt,
      `cus_mail${customer}`,
    )
  }
  const consent = (customer: number, createdAt: number, source = "account") =>
    run(
      t.db,
      `INSERT INTO consents (customer_id, channel, purpose, status, source, created_at)
       SELECT id, 'email', 'marketing', 'granted', ?, ? FROM customers WHERE public_id = ?`,
      source,
      createdAt,
      `cus_mail${customer}`,
    )
  return { ...t, channelId, save, at, order, consent }
}

describeOnTargets("automatic marketing e-mails", (getDb) => {
  it("welcomes each new subscriber once, and nobody from before or from an import", async () => {
    const t = await setup(getDb, 4)
    t.consent(1, NOW - 2 * HOUR)
    await t.save({ kind: "welcome", enabled: true, delayHours: 1 })
    t.consent(2, NOW + 1)
    t.consent(3, NOW + 1, "import")
    // A subscriber of long ago ticks the box again.
    t.consent(4, NOW - 400 * DAY)
    t.consent(4, NOW + 1)

    expect(await t.at(NOW + 1)).toEqual([])
    expect(await t.at(NOW + 2 * HOUR)).toEqual(["m2@x.test"])
    expect(await t.at(NOW + 3 * HOUR)).toEqual([])
    const [welcome] = await listAutomations(t.platform, t.channelId)
    expect(welcome).toMatchObject({ kind: "welcome", enabled: true, sentCount: 1 })
    expect(t.sent[0]?.html).toContain("utm_campaign=welcome")
    expect(t.sent[0]?.headers).toHaveProperty("List-Unsubscribe")
  })

  it("thanks for the first paid order only", async () => {
    const t = await setup(getDb, 3)
    await t.save({ kind: "first_order", enabled: true, delayHours: 24 })
    t.order(1, NOW - 100 * DAY)
    t.order(1, NOW + 1)
    t.order(2, NOW + 1)
    t.order(3, NOW + 1, "cancelled")
    expect(await t.at(NOW + DAY + HOUR)).toEqual(["m2@x.test"])
    t.order(2, NOW + 2 * DAY)
    expect(await t.at(NOW + 4 * DAY)).toEqual([])
  })

  it("invites to a second order unless there is one", async () => {
    const t = await setup(getDb)
    await t.save({ kind: "second_order", enabled: true, delayHours: 48 })
    t.order(1, NOW + 1)
    t.order(2, NOW + 1)
    t.order(2, NOW + DAY)
    expect(await t.at(NOW + 2 * DAY + HOUR)).toEqual(["m1@x.test"])
  })

  it("wins a customer back again after another order and another silence", async () => {
    const t = await setup(getDb)
    // Turned on when the first silence is about to be long enough; the other one is long over.
    t.order(1, NOW - 60 * DAY + HOUR)
    t.order(2, NOW - 90 * DAY)
    await t.save({ kind: "win_back", enabled: true })
    expect(await t.at(NOW + 2 * HOUR)).toEqual(["m1@x.test"])
    expect(await t.at(NOW + DAY)).toEqual([])
    t.order(1, NOW + 5 * DAY)
    expect(await t.at(NOW + 65 * DAY + HOUR)).toEqual(["m1@x.test"])
  })

  it("mails nobody who said no, and stops at once when turned off", async () => {
    const t = await setup(getDb)
    await t.save({ kind: "first_order", enabled: true, delayHours: 0 })
    t.order(1, NOW + 1)
    t.order(2, NOW + 1)
    run(
      t.db,
      `UPDATE customer_consent_state SET status = 'withdrawn'
       WHERE customer_id = (SELECT id FROM customers WHERE public_id = 'cus_mail1')`,
    )
    await runEmailAutomations(t.platform, NOW + HOUR)
    await t.save({ kind: "first_order", enabled: false }, NOW + HOUR)
    expect(await t.at(NOW + HOUR)).toEqual([])
  })

  it("needs a mail service to turn on, and keeps the start time on later edits", async () => {
    const t = await setup(getDb)
    const { email: _, ...noSender } = t.delivery
    await expect(
      t.save({ kind: "welcome", enabled: true }, NOW, noSender as typeof t.delivery),
    ).rejects.toMatchObject({ code: "INVALID_STATE" })
    await expect(t.save({ kind: "welcome", delayHours: -1 })).rejects.toMatchObject({
      code: "INVALID_INPUT",
    })
    await t.save({ kind: "welcome", enabled: true })
    const saved = await t.save({ kind: "welcome", body: "<p>Hi</p><script>1</script>" }, NOW + DAY)
    expect(saved).toMatchObject({ enabled: true, body: "<p>Hi</p>" })
    expect(one(t.db, "SELECT enabled_at FROM email_automations")).toBe(NOW)
    expect(
      one(t.db, "SELECT count(*) FROM audit_log WHERE action = 'emailAutomations:update'"),
    ).toBe(2)
  })
})
