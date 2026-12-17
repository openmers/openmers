import { describeOnTargets } from "@openmers/test-utils"
import type Database from "better-sqlite3"
import { expect, it } from "vitest"
import { sqlitePlatform } from "../__testing__/sqlitePlatform"
import { listAgentDrafts } from "./drafts"

const NOW = 1_700_000_000_000

function seedChannel(db: Database.Database, publicId: string, code: string): number {
  db.prepare(
    `INSERT INTO channels
       (public_id, code, is_default, default_currency, currencies, default_lang, langs, created_at, updated_at)
     VALUES (?, ?, 0, 'USD', '["USD"]', 'en', '["en"]', ?, ?)`,
  ).run(publicId, code, NOW, NOW)
  return Number(db.prepare("SELECT id FROM channels WHERE code = ?").pluck().get(code))
}

function seedSession(
  db: Database.Database,
  publicId: string,
  adminUserId: number,
  channelId: number,
): number {
  db.prepare(
    `INSERT INTO agent_sessions
       (public_id, admin_user_id, channel_id, title, status, model, created_at, updated_at)
     VALUES (?, ?, ?, 't', 'idle', NULL, ?, ?)`,
  ).run(publicId, adminUserId, channelId, NOW, NOW)
  return Number(
    db.prepare("SELECT id FROM agent_sessions WHERE public_id = ?").pluck().get(publicId),
  )
}

function seedCall(
  db: Database.Database,
  input: {
    sessionId: number
    callId: string
    undo: unknown
    createdAt: number
    status?: string
    undoneAt?: number | null
  },
) {
  db.prepare(
    `INSERT INTO agent_tool_calls
       (session_id, message_seq, call_id, name, input, risk, status, undo, undone_at, created_at, updated_at)
     VALUES (?, 1, ?, 'create', '{}', 'write', ?, ?, ?, ?, ?)`,
  ).run(
    input.sessionId,
    input.callId,
    input.status ?? "done",
    input.undo === null ? null : JSON.stringify(input.undo),
    input.undoneAt ?? null,
    input.createdAt,
    input.createdAt,
  )
}

function seedProduct(
  db: Database.Database,
  publicId: string,
  name: string,
  status: string,
  deletedAt: number | null = null,
) {
  db.prepare(
    `INSERT INTO products (public_id, status, version, deleted_at, created_at, updated_at)
     VALUES (?, ?, 0, ?, ?, ?)`,
  ).run(publicId, status, deletedAt, NOW, NOW)
  const id = Number(db.prepare("SELECT id FROM products WHERE public_id = ?").pluck().get(publicId))
  db.prepare(
    `INSERT INTO product_translations (product_id, lang, name, slug, created_at, updated_at)
     VALUES (?, 'en', ?, ?, ?, ?)`,
  ).run(id, name, publicId, NOW, NOW)
}

function seedPromotion(db: Database.Database, publicId: string, name: string, enabled: number) {
  db.prepare(
    `INSERT INTO promotions
       (public_id, name, enabled, priority, conditions, actions, stackable, created_at, updated_at)
     VALUES (?, ?, ?, 0, '[]', '[]', 0, ?, ?)`,
  ).run(publicId, name, enabled, NOW, NOW)
}

function seedPaymentMethod(db: Database.Database, code: string, name: string, enabled: number) {
  db.prepare(
    `INSERT INTO payment_methods
       (code, name, position, handler_code, handler_args, enabled, created_at, updated_at)
     VALUES (?, ?, 0, 'cashOnDelivery', '{}', ?, ?, ?)`,
  ).run(code, name, enabled, NOW, NOW)
}

describeOnTargets("agent drafts", (getDb) => {
  it("lists only still-draft creations of the admin's sessions in the channel, newest first", async () => {
    const db = getDb()
    const platform = sqlitePlatform(db)
    const main = seedChannel(db, "chn_main", "main")
    const second = seedChannel(db, "chn_second", "second")
    db.prepare(
      `INSERT INTO admin_users (id, public_id, name, email, status, created_at, updated_at)
       VALUES (1, 'adm_a', 'A', 'a@example.com', 'active', ?, ?)`,
    ).run(NOW, NOW)
    db.prepare(
      `INSERT INTO admin_users (id, public_id, name, email, status, created_at, updated_at)
       VALUES (2, 'adm_b', 'B', 'b@example.com', 'active', ?, ?)`,
    ).run(NOW, NOW)
    const s1 = seedSession(db, "ags_a_main", 1, main)
    const s2 = seedSession(db, "ags_b_main", 2, main)
    const s3 = seedSession(db, "ags_a_second", 1, second)

    seedProduct(db, "prod_draft", "Draft tee", "draft")
    seedProduct(db, "prod_active", "Active tee", "active")
    seedProduct(db, "prod_deleted", "Deleted tee", "draft", NOW)
    seedProduct(db, "prod_other", "Other admin tee", "draft")
    seedPromotion(db, "prm_off", "Ten off", 0)
    seedPromotion(db, "prm_on", "Live promo", 1)
    seedPromotion(db, "prm_second", "Second channel", 0)
    seedPaymentMethod(db, "cod_off", "Cash", 0)
    seedPaymentMethod(db, "card_on", "Card", 1)

    seedCall(db, {
      sessionId: s1,
      callId: "c1",
      undo: { kind: "product.create", publicId: "prod_draft", versionAfter: 0 },
      createdAt: 100,
    })
    seedCall(db, {
      sessionId: s1,
      callId: "c2",
      undo: { kind: "promotion.create", publicId: "prm_off" },
      createdAt: 200,
    })
    seedCall(db, {
      sessionId: s1,
      callId: "c3",
      undo: { kind: "paymentMethod.create", publicId: "cod_off" },
      createdAt: 300,
    })
    seedCall(db, {
      sessionId: s1,
      callId: "c4",
      undo: { kind: "product.create", publicId: "prod_active", versionAfter: 0 },
      createdAt: 400,
    })
    seedCall(db, {
      sessionId: s1,
      callId: "c5",
      undo: { kind: "product.create", publicId: "prod_deleted", versionAfter: 0 },
      createdAt: 500,
    })
    seedCall(db, {
      sessionId: s1,
      callId: "c6",
      undo: { kind: "product.create", publicId: "prod_draft", versionAfter: 0 },
      createdAt: 600,
      undoneAt: NOW,
    })
    seedCall(db, {
      sessionId: s1,
      callId: "c7",
      undo: { kind: "product.create", publicId: "prod_draft", versionAfter: 0 },
      createdAt: 700,
      status: "failed",
    })
    seedCall(db, {
      sessionId: s2,
      callId: "c8",
      undo: { kind: "product.create", publicId: "prod_other", versionAfter: 0 },
      createdAt: 800,
    })
    seedCall(db, {
      sessionId: s3,
      callId: "c9",
      undo: { kind: "promotion.create", publicId: "prm_second" },
      createdAt: 900,
    })

    expect(await listAgentDrafts(platform, main, 1)).toEqual([
      {
        kind: "paymentMethod",
        publicId: "cod_off",
        name: "Cash",
        sessionId: "ags_a_main",
        createdAt: 300,
      },
      {
        kind: "promotion",
        publicId: "prm_off",
        name: "Ten off",
        sessionId: "ags_a_main",
        createdAt: 200,
      },
      {
        kind: "product",
        publicId: "prod_draft",
        name: "Draft tee",
        sessionId: "ags_a_main",
        createdAt: 100,
      },
    ])
    expect((await listAgentDrafts(platform, main)).map((item) => item.publicId)).toEqual([
      "prod_other",
      "cod_off",
      "prm_off",
      "prod_draft",
    ])
    expect(await listAgentDrafts(platform, second, 1)).toEqual([
      {
        kind: "promotion",
        publicId: "prm_second",
        name: "Second channel",
        sessionId: "ags_a_second",
        createdAt: 900,
      },
    ])
  })
})
