import { memoryStorage } from "@openmers/core"
import { createAdminUser } from "@openmers/test-utils"
import { describe, expect, it } from "vitest"
import { rpcTestClient } from "../../rpc/__testing__/hc"
import { HOST, harness, NOW, OWNER, setupAndLogin } from "./__testing__/harness"

const PRODUCT = {
  translations: [{ lang: "en", name: "T-shirt", slug: "tshirt" }],
  options: [
    {
      code: "size",
      name: "Beden",
      values: [
        { code: "s", name: "S" },
        { code: "m", name: "M" },
      ],
    },
  ],
  variants: [
    { sku: "TS-S", taxCategoryCode: "standard", optionValues: [{ option: "size", value: "s" }] },
    { sku: "TS-M", taxCategoryCode: "standard", optionValues: [{ option: "size", value: "m" }] },
  ],
}

describe("admin product endpoints", () => {
  it("no session 401, no permission 403", async () => {
    const h = await harness()
    // Admin is closed until setup finishes (SETUP_REQUIRED); the no-session check comes afterwards.
    expect((await h.call("setup/create", OWNER)).status).toBe(200)
    const anonymous = rpcTestClient(h.app, HOST).admin.products
    expect((await anonymous.list.$post({ json: {} })).status).toBe(401)

    // Second admin without a role: valid session, no `products:read` permission.
    await createAdminUser(h.sqlite.write, {
      publicId: "adm_rolsuz00001",
      name: "R",
      email: "r@example.com",
      password: "rolsuz-parola-1",
      now: NOW,
    })
    const login = await h.call("auth/login", {
      email: "r@example.com",
      password: "rolsuz-parola-1",
    })
    const cookie = login.headers
      .getSetCookie()
      .find((c) => c.startsWith("om_a="))
      ?.split(";")[0]
    const products = rpcTestClient(h.app, HOST, cookie).admin.products
    expect((await products.list.$post({ json: {} })).status).toBe(403)
  })

  it("invalid input returns 400", async () => {
    const h = await harness()
    const products = rpcTestClient(h.app, HOST, await setupAndLogin(h)).admin.products
    const empty = await products.create.$post({ json: { ...PRODUCT, variants: [] } })
    expect(empty.status).toBe(400)
    const badCursor = await products.list.$post({ json: { cursor: "" } })
    expect(badCursor.status).toBe(400)
  })

  it("create → read → list → update → delete flow 200/409/404", async () => {
    const h = await harness()
    const products = rpcTestClient(h.app, HOST, await setupAndLogin(h)).admin.products
    h.setup()

    const created = await products.create.$post({ json: PRODUCT })
    expect(created.status).toBe(200)
    const body = (await created.json()) as {
      ok: boolean
      publicId: string
      version: number
    }
    expect(body).toMatchObject({ ok: true, version: 0 })
    const publicId = body.publicId
    expect(publicId).toMatch(/^prod_/)

    const got = await products.get.$post({ json: { publicId } })
    expect(got.status).toBe(200)
    const detail = (await got.json()) as { variants: unknown[]; publicId: string }
    expect(detail).toMatchObject({ publicId, status: "draft" })
    expect(detail.variants).toHaveLength(2)
    expect(JSON.stringify(detail)).not.toMatch(/"id":\d/)

    const listed = await products.list.$post({ json: { limit: 10 } })
    expect(listed.status).toBe(200)
    expect(await listed.json()).toMatchObject({
      items: [{ publicId, name: "T-shirt", slug: "tshirt", status: "draft" }],
      nextCursor: null,
    })

    const updated = await products.update.$post({
      json: { publicId, version: 0, patch: { robots: "noindex", status: "active" } },
    })
    expect(updated.status).toBe(200)
    expect(await updated.json()).toMatchObject({ version: 1, ok: true })
    const after = await products.get.$post({ json: { publicId } })
    expect(await after.json()).toMatchObject({ status: "active", robots: "noindex" })
    const byStatus = async (status: "active" | "draft") =>
      (
        (await (await products.list.$post({ json: { status } })).json()) as {
          items: unknown[]
        }
      ).items.length
    expect(await byStatus("active")).toBe(1)
    expect(await byStatus("draft")).toBe(0)
    expect((await products.list.$post({ json: { status: "hidden" as never } })).status).toBe(400)

    const conflict = await products.update.$post({
      json: { publicId, version: 0, patch: { robots: "index" } },
    })
    expect(conflict.status).toBe(409)

    const removed = await products.delete.$post({ json: { publicId, version: 1 } })
    expect(removed.status).toBe(200)
    expect((await products.get.$post({ json: { publicId } })).status).toBe(404)
  })

  it("variant endpoints: add → update → refuse to delete the last variant", async () => {
    const h = await harness()
    const products = rpcTestClient(h.app, HOST, await setupAndLogin(h)).admin.products
    h.setup()
    const created = (await (
      await products.create.$post({
        json: {
          translations: [{ lang: "en", name: "Kalem", slug: "kalem" }],
          variants: [{ sku: "K-1", taxCategoryCode: "standard" }],
        },
      })
    ).json()) as { publicId: string }
    const productPublicId = created.publicId

    const added = await products.variants.create.$post({
      json: { productPublicId, variant: { sku: "K-2", taxCategoryCode: "standard" } },
    })
    expect(added.status).toBe(200)
    const variantPublicId = ((await added.json()) as { publicId: string }).publicId

    const patched = await products.variants.update.$post({
      json: { publicId: variantPublicId, productPublicId, version: 0, patch: { sku: "K-2B" } },
    })
    expect(patched.status).toBe(200)

    const removed = await products.variants.remove.$post({
      json: { publicId: variantPublicId, productPublicId, version: 1 },
    })
    expect(removed.status).toBe(200)

    const detail = (await (
      await products.get.$post({ json: { publicId: productPublicId } })
    ).json()) as {
      variants: { publicId: string }[]
    }
    const last = detail.variants[0]
    if (!last) throw new Error("kalan varyant yok")
    const refused = await products.variants.remove.$post({
      json: { publicId: last.publicId, productPublicId, version: 0 },
    })
    expect(refused.status).toBe(400)
  })

  it("list returns a thumbnail URL for a product with an asset and null without", async () => {
    const h = await harness({ storage: memoryStorage() })
    const cookie = await setupAndLogin(h)
    h.setup()
    const products = rpcTestClient(h.app, HOST, cookie).admin.products
    const create = async (slug: string) =>
      (
        (await (
          await products.create.$post({
            json: {
              ...PRODUCT,
              translations: [{ lang: "en", name: slug, slug }],
              variants: PRODUCT.variants.map((v, i) => ({ ...v, sku: `${slug}-${i}` })),
            },
          })
        ).json()) as { publicId: string }
      ).publicId
    const withAsset = await create("with-asset")
    const withoutAsset = await create("without-asset")

    const conn = h.sqlite.write
    conn
      .prepare(
        "INSERT INTO media (public_id, status, bucket, key, created_at, updated_at) VALUES ('med_thumb', 'ready', 'public', 'thumb.jpg', ?, ?)",
      )
      .run(NOW, NOW)
    const mediaId = conn.prepare("SELECT id FROM media WHERE public_id = 'med_thumb'").pluck().get()
    const channelId = conn
      .prepare("SELECT id FROM channels WHERE public_id = 'chn_main'")
      .pluck()
      .get()
    conn
      .prepare("INSERT INTO media_channels (media_id, channel_id, created_at) VALUES (?, ?, ?)")
      .run(mediaId, channelId, NOW)
    conn
      .prepare(
        "INSERT INTO product_assets (product_id, asset_id, position, created_at) VALUES ((SELECT id FROM products WHERE public_id = ?), ?, 0, ?)",
      )
      .run(withAsset, mediaId, NOW)

    const listed = (await (await products.list.$post({ json: { limit: 10 } })).json()) as {
      items: { publicId: string; thumbnailUrl: string | null }[]
    }
    const thumb = (publicId: string) =>
      listed.items.find((item) => item.publicId === publicId)?.thumbnailUrl
    expect(thumb(withAsset)).toContain("thumb.jpg")
    expect(thumb(withoutAsset)).toBeNull()
  })
})
