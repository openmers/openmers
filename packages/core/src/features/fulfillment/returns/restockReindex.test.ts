import { describeOnTargets } from "@openmers/test-utils"
import { expect, it } from "vitest"
import { sqlitePlatform } from "../../__testing__/sqlitePlatform"
import { NOW, seed } from "../__testing__/seed"
import { approveReturn } from "./approveReturn"
import { receiveReturn } from "./receiveReturn"
import { requestReturn } from "./requestReturn"

describeOnTargets("receiveReturn reindex", (getDb) => {
  it("reindexes the restocked product and its bundles when their bucket changes", async () => {
    const db = getDb()
    const s = seed(db)
    const fulfillment = s.run(
      `INSERT INTO fulfillments (public_id, order_id, location_id, kind, state, handler_code,
         delivered_at, created_at, updated_at) VALUES ('ful_1', ?, ?, 'physical', 'delivered',
         'manual', ?, ?, ?)`,
      s.order,
      s.location,
      NOW,
      NOW,
      NOW,
    )
    s.run(
      "INSERT INTO fulfillment_lines (fulfillment_id, order_line_id, quantity) VALUES (?, ?, 3)",
      fulfillment,
      s.line,
    )
    // a two-pack of var_1 on another product; sellable of var_1 starts at 0 (out)
    const pack = s.run(
      "INSERT INTO products (public_id, created_at, updated_at) VALUES ('prod_pack', ?, ?)",
      NOW,
      NOW,
    )
    s.run(
      `INSERT INTO product_variants (public_id, product_id, sku, tax_category_id, base_variant_id,
         unit_factor, created_at, updated_at)
       VALUES ('var_pack', ?, 'PACK', (SELECT id FROM tax_categories), ?, 2, ?, ?)`,
      pack,
      s.variant,
      NOW,
      NOW,
    )
    s.run("UPDATE stock_levels SET on_hand = reserved WHERE variant_id = ?", s.variant)
    const ctx = {
      platform: sqlitePlatform(db),
      now: NOW,
      actor: { type: "admin" as const, id: 1, permissions: new Set<string>() },
      requestId: "req-1",
      channelId: s.channel,
    }
    const one = (query: string, ...args: unknown[]) =>
      db
        .prepare(query)
        .pluck()
        .get(...args)
    const orderPublicId = String(one("SELECT public_id FROM orders WHERE id = ?", s.order))
    const orderLinePublicId = String(one("SELECT public_id FROM order_lines WHERE id = ?", s.line))
    const receiveOne = async () => {
      const { publicId } = await requestReturn(ctx, {
        orderPublicId,
        lines: [{ orderLinePublicId, quantity: 1 }],
        kind: "other",
      })
      await approveReturn(ctx, { returnPublicId: publicId })
      await receiveReturn(ctx, { returnPublicId: publicId })
      const jobs = db
        .prepare("SELECT json_extract(payload, '$.product') FROM outbox WHERE kind = 'reindex'")
        .pluck()
        .all()
      db.prepare("DELETE FROM outbox WHERE kind = 'reindex'").run()
      return jobs
    }

    // 0 → 1: the variant goes out → low, the pack stays out (floor(1 / 2) = 0)
    expect(await receiveOne()).toEqual(["prod_1"])
    // 1 → 2: the variant stays low, the pack goes out → low
    expect(await receiveOne()).toEqual(["prod_pack"])
  })
})
