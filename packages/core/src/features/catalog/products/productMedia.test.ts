import { describeOnTargets } from "@openmers/test-utils"
import { expect, it } from "vitest"
import { sqlitePlatform } from "../../__testing__/sqlitePlatform"
import { createDefaultChannel, loadChannels } from "../../channels"
import { createProduct } from "./createProduct"
import { getProductMedia, setProductMedia } from "./productMedia"
import type { CatalogCtx } from "./types"

const NOW = 1_700_000_000_000

describeOnTargets("product images", (getDb) => {
  async function prepare() {
    const conn = getDb()
    const run = (text: string, ...args: unknown[]) => conn.prepare(text).run(...args)
    const p = sqlitePlatform(conn)
    await createDefaultChannel(p, { publicId: "chn_main", code: "main", domain: "shop.test" }, NOW)
    run(
      "INSERT INTO tax_categories (code, name, created_at, updated_at) VALUES ('standard','Standard',?,?)",
      NOW,
      NOW,
    )
    const channel = (await loadChannels(p))[0]
    if (!channel) throw new Error("missing channel")
    const ctx: CatalogCtx = {
      platform: p,
      channel,
      actor: { type: "admin", id: 1, permissions: new Set(["products:write"]) },
      now: NOW,
      requestId: "req_media",
      lang: "en",
    }
    const image = (id: string, over: { bucket?: string; mime?: string; linked?: boolean } = {}) => {
      const { lastInsertRowid } = run(
        `INSERT INTO media (public_id, status, bucket, key, mime, created_at, updated_at)
         VALUES (?, 'ready', ?, ?, ?, ?, ?)`,
        id,
        over.bucket ?? "public",
        `${id}.jpg`,
        over.mime ?? "image/jpeg",
        NOW,
        NOW,
      )
      if (over.linked === false) return
      run(
        "INSERT INTO media_channels (media_id, channel_id, created_at) VALUES (?, ?, ?)",
        lastInsertRowid,
        channel.id,
        NOW,
      )
    }
    const { publicId } = await createProduct(ctx, {
      status: "active",
      translations: [{ lang: "en", name: "Mug", slug: "mug" }],
      variants: [{ sku: "MUG", taxCategoryCode: "standard" }],
    })
    return { conn, ctx, image, publicId }
  }

  it("keeps the images of an option value apart from the product's own", async () => {
    const { ctx, image } = await prepare()
    for (const id of ["med_a", "med_b"]) image(id)
    const { publicId } = await createProduct(ctx, {
      translations: [{ lang: "en", name: "Cup" }],
      options: [{ code: "color", name: "Color", values: [{ code: "red", name: "Red" }] }],
      variants: [
        { taxCategoryCode: "standard", optionValues: [{ option: "color", value: "red" }] },
      ],
    })
    const optionValue = { option: "color", value: "red" }
    await setProductMedia(ctx, { publicId, mediaIds: ["med_a"] })
    expect(
      await setProductMedia(ctx, { publicId, optionValue, mediaIds: ["med_b"] }),
    ).toMatchObject([{ id: "med_b" }])
    expect((await getProductMedia(ctx, publicId)).map((m) => m.id)).toEqual(["med_a"])
    await setProductMedia(ctx, { publicId, mediaIds: [] })
    expect((await getProductMedia(ctx, publicId, optionValue)).map((m) => m.id)).toEqual(["med_b"])
    const unknown = { ...optionValue, value: "blue" }
    await expect(getProductMedia(ctx, publicId, unknown)).rejects.toMatchObject({
      code: "NOT_FOUND",
    })
  })

  it("replaces the images in order and queues the catalog update", async () => {
    const { conn, ctx, image, publicId } = await prepare()
    for (const id of ["med_a", "med_b", "med_c"]) image(id)
    conn.prepare("DELETE FROM outbox").run()
    await setProductMedia(ctx, { publicId, mediaIds: ["med_b", "med_a"] })
    expect((await getProductMedia(ctx, publicId)).map((m) => m.id)).toEqual(["med_b", "med_a"])
    const jobs = conn.prepare("SELECT count(*) FROM outbox WHERE event = 'product.changed'").pluck()
    expect(jobs.get()).toBe(1)

    await setProductMedia(ctx, { publicId, mediaIds: ["med_c"] })
    expect(await getProductMedia(ctx, publicId)).toMatchObject([{ id: "med_c", key: "med_c.jpg" }])
    expect(await setProductMedia(ctx, { publicId, mediaIds: [] })).toEqual([])
  })

  it("refuses what the storefront could not show and keeps the stored images", async () => {
    const { ctx, image, publicId } = await prepare()
    image("med_ok")
    image("med_private", { bucket: "private" })
    image("med_pdf", { mime: "application/pdf" })
    image("med_other", { linked: false })
    await setProductMedia(ctx, { publicId, mediaIds: ["med_ok"] })
    for (const id of ["med_private", "med_pdf", "med_other", "med_none"]) {
      await expect(
        setProductMedia(ctx, { publicId, mediaIds: ["med_ok", id] }),
      ).rejects.toMatchObject({ code: "INVALID_INPUT" })
    }
    await expect(
      setProductMedia(ctx, { publicId, mediaIds: ["med_ok", "med_ok"] }),
    ).rejects.toMatchObject({ code: "INVALID_INPUT" })
    await expect(setProductMedia(ctx, { publicId: "prod_x", mediaIds: [] })).rejects.toMatchObject({
      code: "NOT_FOUND",
    })
    expect((await getProductMedia(ctx, publicId)).map((m) => m.id)).toEqual(["med_ok"])
  })
})
