import { ANONYMOUS_ACTOR } from "../../../ctx"
import { runOutboxOnce } from "../../../jobs"
import { campaignSetup } from "../../emailCampaigns/__testing__/campaignSetup"
import { NOW, run } from "../../notify/__testing__/notifyHarness"
import {
  type AutomationPatch,
  automationTemplates,
  createAutomation,
  createAutomationHandlers,
  getAutomation,
  runAutomations,
  updateAutomation,
} from "../index"

export const HOUR = 3_600_000
export const DAY = 24 * HOUR

/** A shop with subscribers (`cus_mail1`, …) and what they do; every mail it sends is kept. */
export async function automationSetup(getDb: Parameters<typeof campaignSetup>[0], customers = 2) {
  const t = await campaignSetup(getDb, customers)
  const channelId = t.ref.channelId
  const ctx = (now = NOW) => ({
    platform: t.platform,
    channelId,
    now,
    delivery: t.delivery,
    actor: ANONYMOUS_ACTOR,
  })
  /** The automation of a template, turned on; discounts get a code. */
  const on = async (key: string, patch: AutomationPatch = {}, now = NOW) => {
    const template = automationTemplates("en", "en").find((one) => one.key === key)
    if (!template) throw new Error(key)
    const messages = template.messages.map((message) => ({
      ...message,
      blocks: message.blocks.map((block) =>
        block.type === "discount" ? { ...block, code: "HELLO10" } : block,
      ),
    }))
    const { id } = await createAutomation(ctx(now), { ...template, messages })
    return updateAutomation(ctx(now), id, { enabled: true, ...patch })
  }
  const handlers = createAutomationHandlers(t.delivery)
  /** One maintenance run and the mails it hands out: who got what. */
  const at = async (now: number) => {
    const before = t.sent.length
    await runAutomations(t.platform, now)
    while ((await runOutboxOnce(t.platform, handlers, { now, limit: 200 })).claimed > 0);
    return t.sent.slice(before).map((mail) => `${mail.to} ${mail.subject}`)
  }
  const get = (id: string, now = NOW) => getAutomation(t.platform, channelId, id, { days: 30, now })
  let count = 0
  const order = (customer: number, placedAt: number, state = "placed") => {
    count += 1
    const reservation = run(
      t.db,
      `INSERT INTO checkout_reservations (public_id, cart_id, channel_id, snapshot,
         payment_method_id, status, expires_at, created_at, updated_at)
       VALUES (?, 0, ?, '{}', (SELECT min(id) FROM payment_methods), 'settled', 1, 1, 1)`,
      `rsv_auto${count}`,
      channelId,
    )
    run(
      t.db,
      `INSERT INTO orders (public_id, number, channel_id, customer_id, reservation_id, currency,
         subtotal_net, tax_total, total_gross, discount_total, shipping_total, state,
         payment_status, lang, placed_at, updated_at)
       SELECT ?, ?, ?, id, ?, 'USD', 10, 0, 10, 0, 0, ?, 'paid', 'en', ?, 1
       FROM customers WHERE public_id = ?`,
      `ord_auto${count}`,
      `A-${count}`,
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
  /** A cart with one line, last touched at `at`. */
  const cart = (customer: number, at: number, email: string | null = null) => {
    count += 1
    run(
      t.db,
      `INSERT INTO carts (public_id, channel_id, customer_id, currency, email, expires_at, created_at, updated_at)
       SELECT ?, ?, id, 'USD', ?, ?, 1, ? FROM customers WHERE public_id = ?`,
      `cart_auto${count}`,
      channelId,
      email,
      at + 30 * DAY,
      at,
      `cus_mail${customer}`,
    )
    run(
      t.db,
      `INSERT INTO cart_lines (cart_id, variant_id, quantity, line_key, created_at, updated_at)
       SELECT max(id), (SELECT min(id) FROM product_variants), 2, '', 1, 1 FROM carts`,
    )
    return `cart_auto${count}`
  }
  return { ...t, channelId, ctx, on, at, get, order, consent, cart }
}
