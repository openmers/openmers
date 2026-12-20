import { describeOnTargets } from "@openmers/test-utils"
import type Database from "better-sqlite3"
import { expect, it } from "vitest"
import type { Ctx } from "../../ctx"
import { sqlitePlatform } from "../__testing__/sqlitePlatform"
import { listRecoverableAgentDrafts } from "./recovery"
import { recoverAgentDraft } from "./restore"

const NOW = 1_700_000_000_000
const DAY = 24 * 60 * 60 * 1000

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

function seedUndoneCall(
  db: Database.Database,
  input: { sessionId: number; callId: string; undo: unknown; undoneAt: number },
) {
  db.prepare(
    `INSERT INTO agent_tool_calls
       (session_id, message_seq, call_id, name, input, risk, status, undo, undone_at, created_at, updated_at)
     VALUES (?, 1, ?, 'create', '{}', 'write', 'done', ?, ?, ?, ?)`,
  ).run(
    input.sessionId,
    input.callId,
    JSON.stringify(input.undo),
    input.undoneAt,
    input.undoneAt,
    input.undoneAt,
  )
}

function seedProduct(
  db: Database.Database,
  publicId: string,
  name: string,
  deletedAt: number | null,
) {
  db.prepare(
    `INSERT INTO products (public_id, status, version, deleted_at, created_at, updated_at)
     VALUES (?, 'draft', 1, ?, ?, ?)`,
  ).run(publicId, deletedAt, NOW, NOW)
  const id = Number(db.prepare("SELECT id FROM products WHERE public_id = ?").pluck().get(publicId))
  db.prepare(
    `INSERT INTO product_translations (product_id, lang, name, slug, created_at, updated_at)
     VALUES (?, 'en', ?, ?, ?, ?)`,
  ).run(id, name, publicId, NOW, NOW)
  return id
}

function seedVariant(
  db: Database.Database,
  publicId: string,
  productId: number,
  deletedAt: number | null,
  sku = publicId,
) {
  db.prepare(
    "INSERT OR IGNORE INTO tax_categories (code, name, created_at, updated_at) VALUES ('standard', 'Standard', ?, ?)",
  ).run(NOW, NOW)
  const taxId = Number(
    db.prepare("SELECT id FROM tax_categories WHERE code = 'standard'").pluck().get(),
  )
  db.prepare(
    `INSERT INTO product_variants
       (public_id, product_id, sku, tax_category_id, version, deleted_at, created_at, updated_at)
     VALUES (?, ?, ?, ?, 1, ?, ?, ?)`,
  ).run(publicId, productId, sku, taxId, deletedAt, NOW, NOW)
}

describeOnTargets("agent draft recovery", (getDb) => {
  it("lists undone soft-deleted creations within 7 days and skips hard-deleted kinds", async () => {
    const db = getDb()
    const platform = sqlitePlatform(db)
    const main = seedChannel(db, "chn_main", "main")
    db.prepare(
      `INSERT INTO admin_users (id, public_id, name, email, status, created_at, updated_at)
       VALUES (1, 'adm_a', 'A', 'a@example.com', 'active', ?, ?)`,
    ).run(NOW, NOW)
    const session = seedSession(db, "ags_main", 1, main)
    seedProduct(db, "prod_recent", "Recent tee", NOW)
    seedProduct(db, "prod_old", "Old tee", NOW)
    seedUndoneCall(db, {
      sessionId: session,
      callId: "c1",
      undo: { kind: "product.create", publicId: "prod_recent", versionAfter: 1 },
      undoneAt: NOW - DAY,
    })
    seedUndoneCall(db, {
      sessionId: session,
      callId: "c2",
      undo: { kind: "product.create", publicId: "prod_old", versionAfter: 1 },
      undoneAt: NOW - 8 * DAY,
    })
    seedUndoneCall(db, {
      sessionId: session,
      callId: "c3",
      undo: { kind: "promotion.create", publicId: "prm_gone" },
      undoneAt: NOW - DAY,
    })
    seedUndoneCall(db, {
      sessionId: session,
      callId: "c4",
      undo: { kind: "paymentMethod.create", publicId: "cod_gone" },
      undoneAt: NOW - DAY,
    })

    expect(await listRecoverableAgentDrafts(platform, main, NOW, 1)).toEqual([
      {
        kind: "product",
        publicId: "prod_recent",
        name: "Recent tee",
        sessionId: "ags_main",
        createdAt: NOW - DAY,
        undoneAt: NOW - DAY,
      },
    ])
  })

  it("restores a soft-deleted product and its variants, then reports it gone", async () => {
    const db = getDb()
    const platform = sqlitePlatform(db)
    const main = seedChannel(db, "chn_main", "main")
    const productId = seedProduct(db, "prod_restore", "Restore tee", NOW)
    seedVariant(db, "var_restore", productId, NOW)
    const ctx = {
      platform,
      actor: { type: "admin", id: 1, permissions: new Set<string>() },
      requestId: "req",
      now: NOW,
      channel: { id: main },
    } as unknown as Ctx
    expect(await recoverAgentDraft(ctx, { kind: "product", publicId: "prod_restore" })).toBe(
      "restored",
    )
    expect(
      db.prepare("SELECT deleted_at FROM products WHERE public_id = ?").pluck().get("prod_restore"),
    ).toBeNull()
    expect(
      db
        .prepare("SELECT deleted_at FROM product_variants WHERE public_id = ?")
        .pluck()
        .get("var_restore"),
    ).toBeNull()
    expect(await recoverAgentDraft(ctx, { kind: "product", publicId: "prod_restore" })).toBe(
      "not_found",
    )
    expect(await recoverAgentDraft(ctx, { kind: "promotion", publicId: "prm_x" })).toBe(
      "unsupported",
    )
  })

  it("refuses a restore that would revive a live SKU or orphan a variant", async () => {
    const db = getDb()
    const platform = sqlitePlatform(db)
    const main = seedChannel(db, "chn_main", "main")
    const ctx = {
      platform,
      actor: { type: "admin", id: 1, permissions: new Set<string>() },
      requestId: "req",
      now: NOW,
      channel: { id: main },
    } as unknown as Ctx
    const gone = seedProduct(db, "prod_gone", "Gone tee", NOW)
    seedVariant(db, "var_gone", gone, NOW, "SKU-1")
    const live = seedProduct(db, "prod_live", "Live tee", NOW)
    db.prepare("UPDATE products SET deleted_at = NULL WHERE id = ?").run(live)
    seedVariant(db, "var_live", live, null, "SKU-1")
    seedVariant(db, "var_dup", live, NOW, "SKU-1")
    const deletedLive = seedProduct(db, "prod_other", "Other tee", NOW)
    seedVariant(db, "var_orphan", deletedLive, NOW - 1, "SKU-2")

    expect(await recoverAgentDraft(ctx, { kind: "product", publicId: "prod_gone" })).toBe(
      "conflict",
    )
    expect(await recoverAgentDraft(ctx, { kind: "variant", publicId: "var_dup" })).toBe("conflict")
    expect(await recoverAgentDraft(ctx, { kind: "variant", publicId: "var_orphan" })).toBe(
      "conflict",
    )
    expect(
      db.prepare("SELECT count(*) FROM product_variants WHERE deleted_at IS NULL").pluck().get(),
    ).toBe(1)
  })
})
