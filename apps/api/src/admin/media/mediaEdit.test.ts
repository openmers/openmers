import { getProductView, loadChannels, memoryStorage, reindexProduct } from "@openmers/core"
import { png } from "@openmers/test-utils"
import { expect, it } from "vitest"
import { twoChannels } from "../__testing__/twoChannels"

const mp4 = new Uint8Array([0, 0, 0, 24, ...new TextEncoder().encode("ftypisom"), 0, 0, 2, 0])

async function setup() {
  const storage = memoryStorage()
  const t = await twoChannels({ storage })
  const upload = async (bytes: Uint8Array, mime: string, fileName: string) => {
    const ticket = await t.asOwner("media/create", { mime, bytes: bytes.byteLength, fileName })
    const { id, uploadUrl } = ticket.body as { id: string; uploadUrl: string }
    await storage.put(decodeURIComponent(new URL(uploadUrl).pathname.slice(1)), bytes)
    expect((await t.asOwner("media/confirm", { id })).body).toMatchObject({ status: "ready" })
    return id
  }
  const row = (id: string) =>
    t.h.sqlite.write.prepare("SELECT * FROM media WHERE public_id = ?").get(id) as
      | { key: string; alt: string | null; file_name: string }
      | undefined
  return { ...t, upload, row }
}

it("names, describes, groups and finds files", async () => {
  const t = await setup()
  const id = await t.upload(png(40, 30), "image/png", "red.png")
  await t.upload(png(41, 30), "image/png", "blue.png")
  const patch = { id, fileName: "Red mug.png", alt: "A red mug", folder: "Mugs" }
  expect((await t.asB("media/update", patch)).status).toBe(404)
  expect((await t.asOwner("media/update", patch)).body).toEqual({ ok: true })
  expect((await t.asOwner("media/folders", {})).body).toEqual({ items: ["Mugs"] })
  const ids = async (input: object) =>
    ((await t.asOwner("media/list", input)).body as { items: { id: string }[] }).items.map(
      (item) => item.id,
    )
  expect(await ids({ folder: "Mugs" })).toEqual([id])
  expect(await ids({ q: "a red" })).toEqual([id])
  expect(await ids({ q: "%" })).toEqual([])
})

it("puts a new file where the old one was shown and tells where that is", async () => {
  const t = await setup()
  const old = await t.upload(png(40, 30), "image/png", "old.png")
  const video = await t.upload(mp4, "video/mp4", "clip.mp4")
  const key = t.row(old)?.key ?? ""
  const created = await t.asOwner("products/create", {
    status: "active",
    translations: [{ lang: "en", name: "Mug", description: `<img src="https://cdn/${key}">` }],
    variants: [{ sku: "MUG", taxCategoryCode: "standard" }],
  })
  const { publicId } = created.body as { publicId: string }
  const set = await t.asOwner("products/media/set", { publicId, mediaIds: [video, old] })
  expect(set.body).toMatchObject({ images: [{ video: true }, { video: false }] })
  expect((await t.asOwner("media/usage", { id: old })).body).toEqual({
    items: [{ kind: "product", id: publicId, label: "Mug" }],
  })

  const next = await t.upload(png(50, 50), "image/png", "new.png")
  const newKey = t.row(next)?.key
  expect((await t.asOwner("media/replace", { id: old, withId: video })).status).toBe(400)
  expect((await t.asOwner("media/replace", { id: next, withId: old })).status).toBe(409)
  expect((await t.asOwner("media/replace", { id: old, withId: next })).body).toEqual({ ok: true })
  expect(t.row(old)).toMatchObject({ key: newKey, file_name: "old.png", width: 50 })
  expect(t.row(next)).toBeUndefined()
  const description = t.h.sqlite.write.prepare("SELECT description FROM product_translations")
  expect(description.pluck().get()).toContain(newKey)

  await t.asOwner("media/update", { id: old, alt: "A mug" })
  await reindexProduct(t.h.platform, publicId)
  const channel = (await loadChannels(t.h.platform)).find((item) => item.id === 1)
  if (!channel) throw new Error("no channel")
  const view = await getProductView({ platform: t.h.platform, channel, lang: "en" }, "mug")
  expect(view).toMatchObject({
    videos: [{ url: expect.stringContaining(t.row(video)?.key ?? "?") }],
    images: [{ url: expect.stringContaining(newKey ?? "?"), alt: "A mug" }],
  })
})
