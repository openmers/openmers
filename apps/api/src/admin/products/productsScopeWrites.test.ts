import { createAdminUser } from "@openmers/test-utils"
import { describe, expect, it } from "vitest"
import { rpcTestClient } from "../../rpc/__testing__/hc"
import { cookieOf, HOST, harness, NOW, pair, setupAndLogin } from "./__testing__/harness"

const item = (suffix: string, sku: string) => ({
  translations: [{ lang: "en", name: `Product ${suffix}`, slug: `product-${suffix}` }],
  variants: [{ sku, taxCategoryCode: "standard" }],
})

/**
 * A `products:write` admin in every channel, bound by a policy to the `secondary` channel: the
 * hidden product passes every channel check, so only the record policy can stop the writes.
 */
async function scoped() {
  const h = await harness()
  const owner = rpcTestClient(h.app, HOST, await setupAndLogin(h)).admin.products
  h.setup()
  const create = async (suffix: string, sku: string) => {
    const res = await owner.create.$post({ json: item(suffix, sku) })
    expect(res.status).toBe(200)
    return ((await res.json()) as { publicId: string }).publicId
  }
  const visible = await create("visible", "VIS-1")
  const hidden = await create("hidden", "HID-1")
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
    email: "writer@example.com",
    password: "writer-pass-123",
    role: {
      code: "scoped_writer",
      permissions: ["products:read", "products:write", "products:delete"],
    },
    now: NOW,
  })
  h.sqlite.write
    .prepare(
      `INSERT INTO access_policies
         (public_id, name, role_id, admin_id, resource, condition, active, created_at, updated_at)
       VALUES ('pol_products_write', 'test', NULL, ?, 'products', ?, 1, ?, ?)`,
    )
    .run(admin.id, JSON.stringify({ channel: secondary }), NOW, NOW)
  const login = await h.call("auth/login", {
    email: "writer@example.com",
    password: "writer-pass-123",
  })
  const variantOf = (publicId: string) =>
    (
      h.sqlite.write
        .prepare(
          `SELECT v.public_id AS id FROM product_variants v
           JOIN products p ON p.id = v.product_id WHERE p.public_id = ?`,
        )
        .get(publicId) as { id: string }
    ).id
  return {
    products: rpcTestClient(h.app, HOST, pair(cookieOf(login))).admin.products,
    visible,
    hidden,
    hiddenVariant: variantOf(hidden),
  }
}

describe("admin product writes under a products record policy", () => {
  it("answers 404 for single writes to a product outside the policy", async () => {
    const { products, visible, hidden, hiddenVariant } = await scoped()
    const statuses = await Promise.all([
      products.update.$post({
        json: { publicId: hidden, version: 0, patch: { robots: "noindex" } },
      }),
      products.duplicate.$post({ json: { publicId: hidden } }),
      products.setOptions.$post({ json: { publicId: hidden, version: 0, options: [] } }),
      products.delete.$post({ json: { publicId: hidden, version: 0 } }),
      products.variants.create.$post({
        json: { productPublicId: hidden, variant: { sku: "HID-2", taxCategoryCode: "standard" } },
      }),
      products.variants.update.$post({
        json: { publicId: hiddenVariant, productPublicId: hidden, version: 0, patch: { sku: "X" } },
      }),
      products.variants.remove.$post({
        json: { publicId: hiddenVariant, productPublicId: hidden, version: 0 },
      }),
      products.variants.changeUnitFactor.$post({
        json: { variantId: hiddenVariant, unitFactor: 2 },
      }),
      products.digital.list.$post({ json: { variantId: hiddenVariant } }),
    ])
    expect(statuses.map((res) => res.status)).toEqual(Array(statuses.length).fill(404))

    const allowed = await products.update.$post({
      json: { publicId: visible, version: 0, patch: { robots: "noindex" } },
    })
    expect(allowed.status).toBe(200)
  })

  it("reports an out-of-scope product as missing in bulk delete, upsert and CSV import", async () => {
    const { products, hidden } = await scoped()
    const deleted = (await (
      await products.deleteMany.$post({ json: { items: [{ publicId: hidden, version: 0 }] } })
    ).json()) as { ok: boolean; code?: string }[]
    expect(deleted).toEqual([expect.objectContaining({ ok: false, code: "NOT_FOUND" })])

    const upserted = (await (
      await products.upsertMany.$post({ json: { items: [item("hidden-2", "HID-1")] } })
    ).json()) as { ok: boolean; code?: string }[]
    expect(upserted).toEqual([expect.objectContaining({ ok: false, code: "NOT_FOUND" })])

    const imported = (await (
      await products.importCsv.$post({
        json: { csv: "sku,name,taxCategoryCode\nHID-1,Renamed,standard" },
      })
    ).json()) as { counts: { failed: number }; rows: { code?: string }[] }
    expect(imported.counts.failed).toBe(1)
    expect(imported.rows[0]?.code).toBe("NOT_FOUND")
  })
})
