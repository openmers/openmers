import { describe, expect, it } from "vitest"
import { prepare } from "./__testing__/facetValuesHarness"
import { createProduct } from "./createProduct"
import { getProduct } from "./queries/getProduct"
import { updateProduct } from "./updateProduct"

describe("updateProduct translations", () => {
  it("keeps channel override rows and the social column of general rows", async () => {
    const h = await prepare()
    const created = await createProduct(h.ctx, {
      status: "active",
      translations: [{ lang: "en", name: "Shirt", slug: "shirt" }],
      variants: [{ sku: "SH-1", taxCategoryCode: "standard" }],
    })
    const run = (sql: string, ...args: unknown[]) => h.conn.prepare(sql).run(...args)
    const get = (sql: string) => h.conn.prepare(sql).pluck().get()
    run(`UPDATE product_translations SET social = '{"title":"Social"}'`)
    run(
      `INSERT INTO product_translations
        (product_id, lang, channel_id, name, slug, created_at, updated_at)
       SELECT product_id, 'en', (SELECT id FROM channels WHERE public_id = 'chn_main'),
        'Channel Shirt', 'channel-shirt', 1, 1 FROM product_translations`,
    )

    await updateProduct(h.ctx, {
      publicId: created.publicId,
      version: created.version,
      patch: {},
      translations: [{ lang: "en", name: "New Shirt", slug: "shirt" }],
    })

    expect(get("SELECT name FROM product_translations WHERE channel_id IS NOT NULL")).toBe(
      "Channel Shirt",
    )
    expect(get("SELECT name FROM product_translations WHERE channel_id IS NULL")).toBe("New Shirt")
    expect(get("SELECT social FROM product_translations WHERE channel_id IS NULL")).toBe(
      '{"title":"Social"}',
    )
  })

  it("sanitises the description and leaves it untouched when translations are not sent", async () => {
    const h = await prepare()
    const created = await createProduct(h.ctx, {
      status: "active",
      translations: [{ lang: "en", name: "Shirt", slug: "shirt" }],
      variants: [{ sku: "SH-1", taxCategoryCode: "standard" }],
    })
    const description = () =>
      h.conn
        .prepare("SELECT description FROM product_translations WHERE channel_id IS NULL")
        .pluck()
        .get() as string
    const updated = await updateProduct(h.ctx, {
      publicId: created.publicId,
      version: created.version,
      patch: {},
      translations: [
        {
          lang: "en",
          name: "Shirt",
          slug: "shirt",
          description: "<p>ok</p><script>alert(1)</script><img src=x onerror=alert(1)>",
        },
      ],
    })
    expect(description()).toContain("<p>ok</p>")
    expect(description()).not.toContain("<script")
    expect(description()).not.toContain("onerror")
    const stored = description()

    await updateProduct(h.ctx, {
      publicId: created.publicId,
      version: updated.version,
      patch: { status: "draft" },
    })
    expect(description()).toBe(stored)
  })

  it("accepts custom fields under the limit and rejects oversized ones and metadata", async () => {
    const h = await prepare()
    const base = {
      translations: [{ lang: "en", name: "Shirt", slug: "shirt" }],
      variants: [{ sku: "SH-1", taxCategoryCode: "standard" }],
    }
    const big = { note: "x".repeat(3 * 1024) }
    const huge = { note: "x".repeat(17 * 1024) }
    await expect(createProduct(h.ctx, { ...base, customFields: huge })).rejects.toThrow(
      "customFields:",
    )
    await expect(createProduct(h.ctx, { ...base, metadata: big })).rejects.toThrow("metadata:")
    expect(h.conn.prepare("SELECT count(*) FROM products").pluck().get()).toBe(0)

    const created = await createProduct(h.ctx, { ...base, customFields: { color: "red" } })
    expect(h.conn.prepare("SELECT custom_fields FROM products").pluck().get()).toBe(
      '{"color":"red"}',
    )
    await expect(
      updateProduct(h.ctx, {
        publicId: created.publicId,
        version: created.version,
        patch: { privateMetadata: big },
      }),
    ).rejects.toThrow("privateMetadata:")
    expect(h.conn.prepare("SELECT private_metadata FROM products").pluck().get()).toBeNull()
  })

  it("returns only global translations when a channel override row exists", async () => {
    const h = await prepare()
    const created = await createProduct(h.ctx, {
      status: "active",
      translations: [{ lang: "en", name: "Shirt", slug: "shirt" }],
      variants: [{ sku: "SH-1", taxCategoryCode: "standard" }],
    })
    h.conn
      .prepare(
        `INSERT INTO product_translations
          (product_id, lang, channel_id, name, slug, created_at, updated_at)
         SELECT product_id, 'en', (SELECT id FROM channels WHERE public_id = 'chn_main'),
          'Channel Shirt', 'channel-shirt', 1, 1 FROM product_translations`,
      )
      .run()

    const detail = await getProduct(h.ctx, created.publicId)
    expect(detail?.translations).toHaveLength(1)
    expect(detail?.translations[0]?.name).toBe("Shirt")
  })

  it("records slug history for a language dropped from the translation set", async () => {
    const h = await prepare()
    const created = await createProduct(h.ctx, {
      status: "active",
      translations: [
        { lang: "en", name: "Shirt", slug: "shirt" },
        { lang: "de", name: "Hemd", slug: "hemd" },
      ],
      variants: [{ sku: "SH-1", taxCategoryCode: "standard" }],
    })
    await updateProduct(h.ctx, {
      publicId: created.publicId,
      version: created.version,
      patch: {},
      translations: [{ lang: "en", name: "Shirt", slug: "shirt" }],
    })
    const rows = h.conn.prepare("SELECT lang, slug FROM slug_history").all()
    expect(rows).toEqual([{ lang: "de", slug: "hemd" }])
  })
})
