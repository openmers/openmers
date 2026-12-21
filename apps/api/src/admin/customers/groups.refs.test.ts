import { afterEach, describe, expect, it } from "vitest"
import { closeAll } from "../agent/__testing__/harness"
import { NOW } from "../products/__testing__/harness"
import { group, setup } from "./__testing__/groups"

afterEach(closeAll)

describe("manual customer group references", () => {
  it("refuses to delete a group referenced by a price list, tax rate or promotion", async () => {
    const t = await setup()
    const priceGroup = await group(t, "Price")
    const taxGroup = await group(t, "Tax")
    const promoGroup = await group(t, "Promo")
    const policyGroup = await group(t, "Policy")
    const groupId = (publicId: string) =>
      (
        t.h.sqlite.write
          .prepare("SELECT id FROM customer_groups WHERE public_id = ?")
          .get(publicId) as { id: number }
      ).id
    const priceList = Number(
      t.h.sqlite.write
        .prepare(
          `INSERT INTO price_lists (public_id, name, channel_id, currency, type, priority,
             includes_tax, status, created_at, updated_at)
           VALUES ('plist_group', 'P', ?, 'EUR', 'sale', 1, 0, 'active', ?, ?)`,
        )
        .run(t.main, NOW, NOW).lastInsertRowid,
    )
    t.h.sqlite.write
      .prepare(
        "INSERT INTO price_list_targets (price_list_id, customer_group_id, created_at) VALUES (?, ?, ?)",
      )
      .run(priceList, groupId(priceGroup), NOW)
    const zone = Number(
      t.h.sqlite.write
        .prepare(
          "INSERT INTO zones (public_id, name, created_at, updated_at) VALUES ('zon_group', 'Z', ?, ?)",
        )
        .run(NOW, NOW).lastInsertRowid,
    )
    const category = Number(
      (
        t.h.sqlite.write.prepare("SELECT id FROM tax_categories WHERE code = 'standard'").get() as
          | { id: number }
          | undefined
      )?.id ?? 0,
    )
    t.h.sqlite.write
      .prepare(
        `INSERT INTO tax_rates (public_id, zone_id, tax_category_id, customer_group_id, rate_bp,
           created_at, updated_at) VALUES ('txr_group', ?, ?, ?, 0, ?, ?)`,
      )
      .run(zone, category, groupId(taxGroup), NOW, NOW)
    t.h.sqlite.write
      .prepare(
        `INSERT INTO promotions (public_id, name, enabled, priority, conditions, actions, stackable,
           created_at, updated_at)
         VALUES ('prm_group', 'P', 1, 0, ?, '[{"code":"linePercent","args":{"bp":1000}}]', 1, ?, ?)`,
      )
      .run(
        JSON.stringify([{ code: "customerGroup", args: { groupIds: [groupId(promoGroup)] } }]),
        NOW,
        NOW,
      )
    t.h.sqlite.write
      .prepare(
        `INSERT INTO access_policies
           (public_id, name, role_id, admin_id, resource, condition, active, created_at, updated_at)
         VALUES ('pol_group_ref', 'test', NULL, ?, 'customers', ?, 1, ?, ?)`,
      )
      .run(t.crmId, JSON.stringify({ group_id: groupId(policyGroup) }), NOW, NOW)
    for (const [id, word] of [
      [priceGroup, "price list"],
      [taxGroup, "tax rate"],
      [promoGroup, "promotion"],
      [policyGroup, "policy"],
    ] as const) {
      const result = await t.asOwner("customers/groups/delete", { id })
      expect(result.status).toBe(409)
      expect(String(result.body.message)).toContain(word)
    }
  })
})
