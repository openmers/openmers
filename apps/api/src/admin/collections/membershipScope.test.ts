import { createAdminUser } from "@openmers/test-utils"
import { describe, expect, it } from "vitest"
import { rpcTestClient } from "../../rpc/__testing__/hc"
import { cookieOf, HOST, harness, NOW, pair, setupAndLogin } from "../products/__testing__/harness"

const item = (suffix: string, sku: string) => ({
  translations: [{ lang: "en", name: `Product ${suffix}`, slug: `product-${suffix}` }],
  variants: [{ sku, taxCategoryCode: "standard" }],
})

/**
 * The owner seeds a collection holding `visible` and `hidden`; a `products:write` admin in every
 * channel is bound by a policy to the `secondary` channel, which only `visible` is linked to.
 */
async function scoped() {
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
  const extra = await create("extra", "EXT-1")
  const created = await owner.collections.create.$post({
    json: { translations: [{ lang: "en", name: "Featured" }] },
  })
  const collectionId = ((await created.json()) as { publicId: string }).publicId
  const added = await owner.collections.addProducts.$post({
    json: { publicId: collectionId, productPublicIds: [visible, hidden] },
  })
  expect(added.status).toBe(200)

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
  h.sqlite.write
    .prepare(
      `INSERT INTO product_channels (product_id, channel_id, created_at)
       VALUES ((SELECT id FROM products WHERE public_id = ?), ?, ?)`,
    )
    .run(extra, secondary, NOW)
  const admin = await createAdminUser(h.sqlite.write, {
    email: "member@example.com",
    password: "member-pass-123",
    role: { code: "scoped_member", permissions: ["products:read", "products:write"] },
    now: NOW,
  })
  h.sqlite.write
    .prepare(
      `INSERT INTO access_policies
         (public_id, name, role_id, admin_id, resource, condition, active, created_at, updated_at)
       VALUES ('pol_collection_member', 'test', NULL, ?, 'products', ?, 1, ?, ?)`,
    )
    .run(admin.id, JSON.stringify({ channel: secondary }), NOW, NOW)
  const login = await h.call("auth/login", {
    email: "member@example.com",
    password: "member-pass-123",
  })
  /** Current stored membership, read with the owner's all-scope session. */
  const members = async () =>
    (
      (await (await owner.collections.get.$post({ json: { publicId: collectionId } })).json()) as {
        productPublicIds: string[]
      }
    ).productPublicIds
  return {
    collections: rpcTestClient(h.app, HOST, pair(cookieOf(login))).admin.collections,
    members,
    collectionId,
    visible,
    hidden,
    extra,
  }
}

describe("admin collection membership under a products record policy", () => {
  it("rejects adding or removing a product outside the policy, writing nothing", async () => {
    const { collections, members, collectionId, visible, hidden, extra } = await scoped()

    const addDenied = await collections.addProducts.$post({
      json: { publicId: collectionId, productPublicIds: [extra, hidden] },
    })
    expect(addDenied.status).toBe(404)
    // The whole request is rejected: the in-scope `extra` is not a member either.
    expect(await members()).toEqual([visible, hidden])

    const removeDenied = await collections.removeProducts.$post({
      json: { publicId: collectionId, productPublicIds: [hidden] },
    })
    expect(removeDenied.status).toBe(404)
    expect(await members()).toEqual([visible, hidden])
  })

  it("checks only the members a replace adds or drops, never the kept ones", async () => {
    const { collections, members, collectionId, visible, hidden, extra } = await scoped()

    // Dropping the out-of-policy `hidden` is a rejection; the kept `visible` stays.
    const dropDenied = await collections.setProducts.$post({
      json: { publicId: collectionId, productPublicIds: [visible] },
    })
    expect(dropDenied.status).toBe(404)
    expect(await members()).toEqual([visible, hidden])

    // Keeping the out-of-policy member is fine: nothing is added or dropped.
    const kept = await collections.setProducts.$post({
      json: { publicId: collectionId, productPublicIds: [visible, hidden] },
    })
    expect(kept.status).toBe(200)

    // Adding an in-scope product passes even though an out-of-policy member is kept.
    const added = await collections.setProducts.$post({
      json: { publicId: collectionId, productPublicIds: [visible, hidden, extra] },
    })
    expect(added.status).toBe(200)
    expect(await members()).toEqual([visible, hidden, extra])
  })
})
