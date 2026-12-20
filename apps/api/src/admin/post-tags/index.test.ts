import { createAdminUser } from "@openmers/test-utils"
import { describe, expect, it } from "vitest"
import { channelId, twoChannels } from "../__testing__/twoChannels"
import { cookieOf, NOW, pair } from "../products/__testing__/harness"

async function setup() {
  const t = await twoChannels()
  // Channel-bound reader: may read tags on wholesale, may not write.
  await createAdminUser(t.h.sqlite.write, {
    publicId: "adm_tag_reader",
    name: "Reader",
    email: "tag-reader@example.com",
    password: "tag-reader-123",
    role: {
      code: "tag_reader",
      permissions: ["pages:read"],
      channelId: channelId(t.h, "chn_wholesale"),
    },
    now: NOW,
  })
  const login = await t.h.call("auth/login", {
    email: "tag-reader@example.com",
    password: "tag-reader-123",
  })
  const reader = pair(cookieOf(login))
  const asReader = (path: string, input: unknown) =>
    t.send(path, input, { cookie: reader, "x-openmers-channel": "wholesale" })
  return { ...t, asReader }
}

const EN = [{ lang: "en", name: "News" }]

describe("admin post tag routes", () => {
  it("401 without session, 403 without pages permission", async () => {
    const t = await setup()
    for (const [path, input] of [
      ["postTags/list", {}],
      ["postTags/get", { publicId: "ptag_x" }],
      ["postTags/create", { translations: EN }],
      ["postTags/update", { publicId: "ptag_x", version: 0, translations: EN }],
      ["postTags/delete", { publicId: "ptag_x", version: 0 }],
    ] as const) {
      const res = await t.send(path, input)
      expect(res.status, path).toBe(401)
      expect(res.body).toMatchObject({ code: "UNAUTHENTICATED" })
    }

    // The wholesale admin has no pages permission at all.
    const noPerm = await t.asB("postTags/list", {})
    expect(noPerm.status).toBe(403)
    expect(noPerm.body).toMatchObject({ code: "FORBIDDEN" })

    // A reader passes the guard but writes are refused.
    expect((await t.asReader("postTags/list", {})).status).toBe(200)
    for (const [path, input] of [
      ["postTags/create", { translations: EN }],
      ["postTags/update", { publicId: "ptag_x", version: 0, translations: EN }],
      ["postTags/delete", { publicId: "ptag_x", version: 0 }],
    ] as const) {
      const res = await t.asReader(path, input)
      expect(res.status, path).toBe(403)
      expect(res.body).toMatchObject({ code: "FORBIDDEN" })
    }
  })

  it("a channel-bound editor may not update or delete global tags", async () => {
    const t = await setup()
    await createAdminUser(t.h.sqlite.write, {
      publicId: "adm_tag_editor",
      name: "Editor",
      email: "tag-editor@example.com",
      password: "tag-editor-123",
      role: {
        code: "tag_editor",
        permissions: ["pages:read", "pages:write"],
        channelId: channelId(t.h, "chn_wholesale"),
      },
      now: NOW,
    })
    const login = await t.h.call("auth/login", {
      email: "tag-editor@example.com",
      password: "tag-editor-123",
    })
    const editor = { cookie: pair(cookieOf(login)), "x-openmers-channel": "wholesale" }
    const publicId = (await t.asOwner("postTags/create", { translations: EN })).body
      .publicId as string
    for (const [path, input] of [
      ["postTags/update", { publicId, version: 0, translations: EN }],
      ["postTags/delete", { publicId, version: 0 }],
    ] as const) {
      const res = await t.send(path, input, editor)
      expect(res.status, path).toBe(403)
      expect(res.body).toMatchObject({ code: "FORBIDDEN" })
    }
    expect((await t.asOwner("postTags/get", { publicId })).body).toMatchObject({ version: 0 })
  })

  it("create → list → get → update → delete", async () => {
    const t = await setup()

    const created = await t.asOwner("postTags/create", {
      translations: [
        { lang: "en", name: "News" },
        { lang: "de", name: "Neuigkeiten" },
      ],
    })
    expect(created.status).toBe(200)
    expect(created.body).toMatchObject({ ok: true, version: 0 })
    const publicId = created.body.publicId as string
    expect(publicId).toMatch(/^ptag_/)

    const list = await t.asOwner("postTags/list", {})
    expect(list.status).toBe(200)
    expect(list.body).toMatchObject({
      items: [
        {
          publicId,
          version: 0,
          name: "News",
          slug: "news",
          createdAt: NOW,
          updatedAt: NOW,
        },
      ],
      nextCursor: null,
    })

    const got = await t.asOwner("postTags/get", { publicId })
    expect(got.status).toBe(200)
    expect(got.body).toMatchObject({
      publicId,
      version: 0,
      translations: [
        { lang: "de", name: "Neuigkeiten", slug: "neuigkeiten" },
        { lang: "en", name: "News", slug: "news" },
      ],
      createdAt: NOW,
      updatedAt: NOW,
    })

    // Tags are global: a reader bound to another channel still sees the tag.
    expect((await t.asReader("postTags/get", { publicId })).status).toBe(200)

    const updated = await t.asOwner("postTags/update", {
      publicId,
      version: 0,
      translations: [{ lang: "en", name: "Updates", slug: "updates" }],
    })
    expect(updated.status).toBe(200)
    expect(updated.body).toEqual({ ok: true, publicId, version: 1 })
    expect((await t.asOwner("postTags/get", { publicId })).body).toMatchObject({
      publicId,
      version: 1,
      translations: [{ lang: "en", name: "Updates", slug: "updates" }],
    })

    const removed = await t.asOwner("postTags/delete", { publicId, version: 1 })
    expect(removed.status).toBe(200)
    expect(removed.body).toEqual({ ok: true, publicId, version: 2 })

    const missing = await t.asOwner("postTags/get", { publicId })
    expect(missing.status).toBe(404)
    expect(missing.body).toEqual({ code: "NOT_FOUND", message: "tag not found" })
    expect((await t.asOwner("postTags/list", {})).body).toEqual({ items: [], nextCursor: null })
  })

  it("404 NOT_FOUND, 409 CONFLICT and validation errors", async () => {
    const t = await setup()

    const missing = await t.asOwner("postTags/get", { publicId: "ptag_missing" })
    expect(missing.status).toBe(404)
    expect(missing.body).toEqual({ code: "NOT_FOUND", message: "tag not found" })

    const updateMissing = await t.asOwner("postTags/update", {
      publicId: "ptag_missing",
      version: 0,
      translations: EN,
    })
    expect(updateMissing.status).toBe(404)
    expect(updateMissing.body).toMatchObject({ code: "NOT_FOUND" })

    const deleteMissing = await t.asOwner("postTags/delete", {
      publicId: "ptag_missing",
      version: 0,
    })
    expect(deleteMissing.status).toBe(409)
    expect(deleteMissing.body).toMatchObject({ code: "CONFLICT" })

    const created = await t.asOwner("postTags/create", { translations: EN })
    const publicId = created.body.publicId as string
    const stale = await t.asOwner("postTags/update", {
      publicId,
      version: 1,
      translations: EN,
    })
    expect(stale.status).toBe(409)
    expect(stale.body).toMatchObject({ code: "CONFLICT" })

    const invalidGet = await t.asOwner("postTags/get", { publicId: "" })
    expect(invalidGet.status).toBe(400)
    expect(invalidGet.body).toMatchObject({ code: "BAD_REQUEST" })
    const issues = (invalidGet.body.data as { issues: { path: string[] }[] }).issues
    expect(issues[0]?.path).toEqual(["publicId"])

    const emptyTranslations = await t.asOwner("postTags/create", { translations: [] })
    expect(emptyTranslations.status).toBe(400)
    expect(emptyTranslations.body).toMatchObject({ code: "BAD_REQUEST" })

    const duplicateLang = await t.asOwner("postTags/create", {
      translations: [
        { lang: "en", name: "One" },
        { lang: "en", name: "Two" },
      ],
    })
    expect(duplicateLang.status).toBe(400)
    expect(duplicateLang.body).toMatchObject({ code: "INVALID_INPUT" })
  })
})
