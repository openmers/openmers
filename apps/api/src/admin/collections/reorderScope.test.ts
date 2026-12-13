import { createAdminUser } from "@openmers/test-utils"
import { describe, expect, it } from "vitest"
import { rpcTestClient } from "../../rpc/__testing__/hc"
import { cookieOf, HOST, harness, NOW, pair, setupAndLogin } from "../products/__testing__/harness"

const item = (suffix: string, sku: string) => ({
  translations: [{ lang: "en", name: `Product ${suffix}`, slug: `product-${suffix}` }],
  variants: [{ sku, taxCategoryCode: "standard" }],
})

describe("admin collection product order", () => {
  it("reorders members; a policy-scoped admin cannot move a product outside its policy", async () => {
    const h = await harness()
    const owner = rpcTestClient(h.app, HOST, await setupAndLogin(h)).admin
    h.setup()
    const create = async (suffix: string, sku: string) => {
      const res = await owner.products.create.$post({ json: item(suffix, sku) })
      expect(res.status).toBe(200)
      return ((await res.json()) as { publicId: string }).publicId
    }
    const visible = await create("visible", "VIS-1")
    const hidden = await create("hidden", "HID-1")
    const created = await owner.collections.create.$post({
      json: { translations: [{ lang: "en", name: "Featured" }] },
    })
    const { publicId } = (await created.json()) as { publicId: string }
    const added = await owner.collections.addProducts.$post({
      json: { publicId, productPublicIds: [visible, hidden] },
    })
    expect(added.status).toBe(200)

    const ownerMove = await owner.collections.reorderProducts.$post({
      json: { publicId, productPublicId: hidden, position: 0 },
    })
    expect(ownerMove.status).toBe(200)
    expect(await ownerMove.json()).toMatchObject({ productPublicIds: [hidden, visible] })

    // A products:write admin bound to a channel only the visible product is linked to.
    const secondary = Number(
      h.sqlite.write
        .prepare(
          `INSERT INTO channels
             (public_id, code, default_currency, currencies, default_lang, langs, created_at, updated_at)
           VALUES ('chn_secondary01', 'secondary', 'USD', '["USD"]', 'en', '["en"]', ?, ?)`,
        )
        .run(NOW, NOW).lastInsertRowid,
    )
    h.sqlite.write
      .prepare(
        `INSERT INTO product_channels (product_id, channel_id, created_at)
         VALUES ((SELECT id FROM products WHERE public_id = ?), ?, ?)`,
      )
      .run(visible, secondary, NOW)
    const admin = await createAdminUser(h.sqlite.write, {
      email: "orderer@example.com",
      password: "orderer-pass-123",
      role: { code: "scoped_orderer", permissions: ["products:read", "products:write"] },
      now: NOW,
    })
    h.sqlite.write
      .prepare(
        `INSERT INTO access_policies
           (public_id, name, role_id, admin_id, resource, condition, active, created_at, updated_at)
         VALUES ('pol_collection_order', 'test', NULL, ?, 'products', ?, 1, ?, ?)`,
      )
      .run(admin.id, JSON.stringify({ channel: secondary }), NOW, NOW)
    const login = await h.call("auth/login", {
      email: "orderer@example.com",
      password: "orderer-pass-123",
    })
    const scoped = rpcTestClient(h.app, HOST, pair(cookieOf(login))).admin.collections

    const denied = await scoped.reorderProducts.$post({
      json: { publicId, productPublicId: hidden, position: 1 },
    })
    expect(denied.status).toBe(404)
    const allowed = await scoped.reorderProducts.$post({
      json: { publicId, productPublicId: visible, position: 0 },
    })
    expect(allowed.status).toBe(200)
    expect(await allowed.json()).toMatchObject({ productPublicIds: [visible, hidden] })

    const notMember = await create("loose", "LOOSE-1")
    expect(
      (
        await owner.collections.reorderProducts.$post({
          json: { publicId, productPublicId: notMember, position: 0 },
        })
      ).status,
    ).toBe(400)
  })
})
