import { describe, expect, it } from "vitest"
import {
  addNote,
  addTag,
  insertAddress,
  insertCustomer,
  NOW,
  type Setup,
  setup,
} from "../merge/__testing__/seed"
import { CustomerError } from "../types"
import { anonymizeCustomer } from "./anonymizeCustomer"

function seed(s: Setup) {
  const c = insertCustomer(s.conn, { channelIds: [s.channelId] })
  const email = `${c.publicId}@example.com`
  const userId = Number(
    s.conn
      .prepare("INSERT INTO users (name, email, created_at, updated_at) VALUES ('U', ?, ?, ?)")
      .run(email, NOW, NOW).lastInsertRowid,
  )
  s.conn.prepare("UPDATE customers SET user_id = ? WHERE id = ?").run(userId, c.id)
  s.conn
    .prepare(
      `INSERT INTO sessions (user_id, token, expires_at, customer_id, group_ids, price_list_ids,
         session_version, created_at, updated_at) VALUES (?, 'tok_refused', ?, ?, '[]', '[]', 0, ?, ?)`,
    )
    .run(userId, NOW + 86_400_000, c.id, NOW, NOW)
  insertAddress(s, c.id, 1)
  addNote(s, c.id, 1)
  addTag(s, c.id, "vip")
  const productId = s.conn
    .prepare("INSERT INTO products (public_id, created_at, updated_at) VALUES ('prod_r', ?, ?)")
    .run(NOW, NOW).lastInsertRowid
  s.conn
    .prepare(
      "INSERT INTO bia_wishlist_items (channel_id, customer_id, product_id, created_at) VALUES (?, ?, ?, ?)",
    )
    .run(s.channelId, c.id, productId, NOW)
  s.conn
    .prepare(
      `INSERT INTO bia_reviews_reviews (public_id, product_id, customer_id, rating, body, display_name,
         locale, created_at, updated_at) VALUES ('rev_r', ?, ?, 5, 'ok', 'Jo', 'en', ?, ?)`,
    )
    .run(productId, c.id, NOW, NOW)
  s.conn
    .prepare(
      `INSERT INTO outbox (public_id, kind, event, payload, status, priority, next_attempt_at, created_at, updated_at)
       VALUES ('evt_refused', 'notify', 'notify.send', ?, 'pending', 0, ?, ?, ?)`,
    )
    .run(JSON.stringify({ recipient: email }), NOW, NOW, NOW)
  return { ...c, userId }
}

const count = (s: Setup, sql: string, ...args: unknown[]) =>
  s.conn
    .prepare(`SELECT count(*) FROM ${sql}`)
    .pluck()
    .get(...args)

function snapshot(s: Setup, c: { id: number; userId: number }) {
  return {
    sessions: count(s, "sessions WHERE customer_id = ?", c.id),
    addresses: count(s, "addresses WHERE customer_id = ?", c.id),
    notes: count(s, "customer_notes WHERE customer_id = ?", c.id),
    tags: count(s, "customer_tags WHERE customer_id = ?", c.id),
    wishlist: count(s, "bia_wishlist_items WHERE customer_id = ?", c.id),
    reviews: count(s, "bia_reviews_reviews WHERE customer_id = ? AND display_name = 'Jo'", c.id),
    outbox: count(s, "outbox"),
    user: count(s, "users WHERE id = ?", c.userId),
  }
}

const erase = (s: Setup, publicId: string) =>
  anonymizeCustomer(s.platform, { customerPublicId: publicId, channelId: s.channelId, now: NOW })

describe("anonymizeCustomer refused batch", () => {
  it("deletes nothing when a legal hold lands between the check and the batch", async () => {
    const s = await setup()
    const c = seed(s)
    const before = snapshot(s, c)
    const atomic = s.platform.atomic.bind(s.platform)
    s.platform.atomic = async (stmts) => {
      s.conn.prepare("UPDATE customers SET legal_hold = 1 WHERE id = ?").run(c.id)
      return atomic(stmts)
    }

    const error = await erase(s, c.publicId).catch((e: unknown) => e)

    expect(error).toBeInstanceOf(CustomerError)
    expect((error as CustomerError).code).toBe("LEGAL_HOLD")
    expect(Object.values(before).every((n) => n === 1)).toBe(true)
    expect(snapshot(s, c)).toEqual(before)
  })

  it("writes no audit row when a concurrent anonymization already won the guard", async () => {
    const s = await setup()
    const c = seed(s)
    const atomic = s.platform.atomic.bind(s.platform)
    s.platform.atomic = async (stmts) => {
      s.conn
        .prepare("UPDATE customers SET state = 'anonymized', user_id = NULL WHERE id = ?")
        .run(c.id)
      return atomic(stmts)
    }

    expect((await erase(s, c.publicId)).changed).toBe(false)
    expect(count(s, "audit_log WHERE action = 'customers:write'")).toBe(0)
  })

  it("erases everything when the guard holds", async () => {
    const s = await setup()
    const c = seed(s)

    expect((await erase(s, c.publicId)).changed).toBe(true)

    expect(snapshot(s, c)).toEqual({
      sessions: 0,
      addresses: 0,
      notes: 0,
      tags: 0,
      wishlist: 0,
      reviews: 0,
      outbox: 0,
      user: 0,
    })
    expect(count(s, "bia_reviews_reviews WHERE display_name = 'Anonymous'")).toBe(1)
  })
})
