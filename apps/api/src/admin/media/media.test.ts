import { memoryStorage } from "@openmers/core"
import { createAdminUser, png } from "@openmers/test-utils"
import { describe, expect, it } from "vitest"
import { twoChannels } from "../__testing__/twoChannels"
import { cookieOf, NOW, pair } from "../products/__testing__/harness"

async function setup() {
  const storage = memoryStorage()
  const t = await twoChannels({ storage })
  const auditRows = (action: string) =>
    t.h.sqlite.write
      .prepare(
        "SELECT action, actor_type, entity_public_id, before, after FROM audit_log WHERE action = ?",
      )
      .all(action) as {
      action: string
      actor_type: string
      entity_public_id: string
      before: string | null
      after: string | null
    }[]
  return { ...t, storage, auditRows }
}

async function noPermissionAdmin(t: Awaited<ReturnType<typeof setup>>) {
  await createAdminUser(t.h.sqlite.write, {
    name: "No role",
    email: "norole-med@example.com",
    password: "norole-med-123",
    now: NOW,
  })
  const cookie = pair(
    cookieOf(
      await t.h.call("auth/login", { email: "norole-med@example.com", password: "norole-med-123" }),
    ),
  )
  return (path: string, input: unknown) => t.send(path, input, { cookie })
}

/** Direct upload to the signed URL (memory driver: the path is the key). */
const putTo = (storage: ReturnType<typeof memoryStorage>, uploadUrl: string, bytes: Uint8Array) =>
  storage.put(decodeURIComponent(new URL(uploadUrl).pathname.slice(1)), bytes, {
    contentType: "image/png",
  })

describe("admin media routes", () => {
  it("unauthenticated answers 401", async () => {
    const t = await setup()
    expect((await t.send("media/create", { mime: "image/png", bytes: 10 })).status).toBe(401)
    expect((await t.send("media/confirm", { id: "med_x" })).status).toBe(401)
    expect((await t.send("media/list", {})).status).toBe(401)
    expect((await t.send("media/delete", { id: "med_x" })).status).toBe(401)
  })

  it("an admin without media permissions answers 403", async () => {
    const t = await setup()
    const noPerm = await noPermissionAdmin(t)
    expect((await noPerm("media/create", { mime: "image/png", bytes: 10 })).status).toBe(403)
    expect((await noPerm("media/confirm", { id: "med_x" })).status).toBe(403)
    expect((await noPerm("media/list", {})).status).toBe(403)
    expect((await noPerm("media/delete", { id: "med_x" })).status).toBe(403)
  })

  it("accepts only a plain decimal list cursor", async () => {
    const t = await setup()
    for (const cursor of [" ", "1e3", "0x10", "-1", "1.5"]) {
      expect((await t.asOwner("media/list", { cursor })).status).toBe(400)
    }
    expect((await t.asOwner("media/list", { cursor: "5" })).status).toBe(200)
  })

  it("create, confirm, list and delete are channel-scoped; delete writes an audit row", async () => {
    const t = await setup()
    const image = png(400, 300)
    const ticket = await t.asOwner("media/create", {
      mime: "image/png",
      bytes: image.byteLength,
      fileName: "logo.png",
    })
    expect(ticket.status).toBe(200)
    const id = (ticket.body as { id: string; uploadUrl: string }).id
    const uploadUrl = (ticket.body as { uploadUrl: string }).uploadUrl

    // Confirm before the object exists is a conflict; another channel's admin cannot confirm it.
    expect((await t.asOwner("media/confirm", { id })).status).toBe(409)
    expect((await t.asB("media/confirm", { id })).status).toBe(404)

    await putTo(t.storage, uploadUrl, image)
    const confirmed = await t.asOwner("media/confirm", { id })
    expect(confirmed.status).toBe(200)
    expect(confirmed.body).toMatchObject({ id, status: "ready", width: 400, height: 300 })

    const listed = await t.asOwner("media/list", {})
    expect(listed.status).toBe(200)
    expect((listed.body as { items: { id: string }[] }).items).toEqual([
      expect.objectContaining({ id }),
    ])
    // Wholesale-bound admin on wholesale: the main channel's item is not listed.
    expect((await t.asB("media/list", {})).body).toEqual({ items: [], nextCursor: null })

    // Another channel cannot delete the item (record is not in a channel the admin holds).
    expect((await t.asB("media/delete", { id })).status).toBe(404)
    expect(t.auditRows("media:delete")).toEqual([])

    // A channel-bound admin on the main channel has no permission there.
    const boundOnMain = await t.send(
      "media/delete",
      { id },
      { cookie: t.b, "x-openmers-channel": "main" },
    )
    expect(boundOnMain.status).toBe(403)

    const removed = await t.asOwner("media/delete", { id })
    expect(removed.status).toBe(200)
    expect(removed.body).toEqual({ ok: true })
    const [audit] = t.auditRows("media:delete")
    expect(audit).toMatchObject({ actor_type: "admin", entity_public_id: id })
    expect(JSON.parse(audit?.before ?? "")).toEqual({
      id,
      key: expect.stringMatching(/^public\/media\/[a-f0-9]+\.png$/),
      channelIds: [1],
    })
    expect((await t.asOwner("media/list", {})).body).toEqual({ items: [], nextCursor: null })

    // Deleting again is 404 and writes no second audit row.
    expect((await t.asOwner("media/delete", { id })).status).toBe(404)
    expect(t.auditRows("media:delete")).toHaveLength(1)
  })
})
