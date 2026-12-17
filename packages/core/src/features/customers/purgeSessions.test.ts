import { describe, expect, it } from "vitest"
import { anonymizeCustomer } from "./admin/anonymizeCustomer"
import { insertCustomer, NOW, type Setup, setup } from "./merge/__testing__/seed"

function seedIdentity(s: Setup, tag: string) {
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
         session_version, created_at, updated_at) VALUES (?, ?, ?, ?, '[]', '[]', 0, ?, ?)`,
    )
    .run(userId, `tok_${tag}`, NOW + 86_400_000, c.id, NOW, NOW)
  s.conn
    .prepare(
      `INSERT INTO auth_handoffs (user_id, token_hash, expires_at, created_at)
       VALUES (?, ?, ?, ?)`,
    )
    .run(userId, `handoff_${tag}`, NOW + 60_000, NOW)
  s.conn
    .prepare(
      `INSERT INTO password_reset_tokens (user_id, token_hash, expires_at, created_at)
       VALUES (?, ?, ?, ?)`,
    )
    .run(userId, `reset_${tag}`, NOW + 60_000, NOW)
  return { ...c, userId }
}

const count = (s: Setup, table: string, where: string, ...args: unknown[]) =>
  s.conn
    .prepare(`SELECT count(*) FROM ${table} WHERE ${where}`)
    .pluck()
    .get(...args)

describe("anonymizeCustomer session purge", () => {
  it("deletes the customer's sessions, hand-offs and reset tokens, keeping another customer's", async () => {
    const s = await setup()
    const target = seedIdentity(s, "target")
    const other = seedIdentity(s, "other")

    await anonymizeCustomer(s.platform, {
      customerPublicId: target.publicId,
      channelId: s.channelId,
      now: NOW,
    })

    expect(count(s, "sessions", "customer_id = ?", target.id)).toBe(0)
    expect(count(s, "sessions", "user_id = ?", target.userId)).toBe(0)
    expect(count(s, "auth_handoffs", "user_id = ?", target.userId)).toBe(0)
    expect(count(s, "password_reset_tokens", "user_id = ?", target.userId)).toBe(0)

    expect(count(s, "sessions", "customer_id = ?", other.id)).toBe(1)
    expect(count(s, "sessions", "user_id = ?", other.userId)).toBe(1)
    expect(count(s, "auth_handoffs", "user_id = ?", other.userId)).toBe(1)
    expect(count(s, "password_reset_tokens", "user_id = ?", other.userId)).toBe(1)
  })
})
