import { createAdminUser } from "@openmers/test-utils"
import { expect } from "vitest"
import { rpcTestClient } from "../../../rpc/__testing__/hc"
import { cookieOf, HOST, harness, NOW, pair, setupAndLogin } from "./harness"

const item = (suffix: string, sku: string) => ({
  translations: [{ lang: "en", name: `Product ${suffix}`, slug: `product-${suffix}` }],
  variants: [{ sku, taxCategoryCode: "standard" }],
})

/**
 * Two products on the main channel (`visible` with SKU `VIS-1`, `hidden` with `HID-1`) and an
 * all-channel admin holding `permissions` under a `products` policy that only lets `visible` through
 * (it is the only one also linked to a second channel, the policy's condition).
 */
export async function scopedAdmin(permissions: string[]) {
  const h = await harness()
  h.setup()
  const cookie = await setupAndLogin(h)
  const owner = rpcTestClient(h.app, HOST, cookie).admin
  const conn = h.sqlite.write
  const create = async (suffix: string, sku: string) => {
    const res = await owner.products.create.$post({ json: item(suffix, sku) })
    expect(res.status).toBe(200)
    const { publicId } = (await res.json()) as { publicId: string }
    const variant = conn
      .prepare(
        `SELECT v.public_id FROM product_variants v
         JOIN products p ON p.id = v.product_id WHERE p.public_id = ?`,
      )
      .pluck()
      .get(publicId) as string
    return { publicId, variant }
  }
  const visible = await create("visible", "VIS-1")
  const hidden = await create("hidden", "HID-1")
  const secondary = Number(
    conn
      .prepare(
        `INSERT INTO channels
           (public_id, code, default_currency, currencies, default_lang, langs, created_at, updated_at)
         VALUES ('chn_secondary01', 'secondary', 'USD', '["USD"]', 'en', '["en"]', ?, ?)`,
      )
      .run(NOW, NOW).lastInsertRowid,
  )
  conn
    .prepare(
      `INSERT INTO product_channels (product_id, channel_id, created_at)
       VALUES ((SELECT id FROM products WHERE public_id = ?), ?, ?)`,
    )
    .run(visible.publicId, secondary, NOW)
  const admin = await createAdminUser(conn, {
    email: "scoped@example.com",
    password: "scoped-pass-123",
    role: { code: "scoped_role", permissions },
    now: NOW,
  })
  conn
    .prepare(
      `INSERT INTO access_policies
         (public_id, name, role_id, admin_id, resource, condition, active, created_at, updated_at)
       VALUES ('pol_scoped', 'test', NULL, ?, 'products', ?, 1, ?, ?)`,
    )
    .run(admin.id, JSON.stringify({ channel: secondary }), NOW, NOW)
  const login = await h.call("auth/login", {
    email: "scoped@example.com",
    password: "scoped-pass-123",
  })
  expect(login.status).toBe(200)
  return {
    h,
    owner,
    ownerCookie: cookie,
    scoped: rpcTestClient(h.app, HOST, pair(cookieOf(login))).admin,
    visible,
    hidden,
  }
}
