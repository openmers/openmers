import { createAdminUser } from "@openmers/test-utils"
import { describe, expect, it } from "vitest"
import { twoChannels } from "../__testing__/twoChannels"
import { cookieOf, NOW, pair } from "../products/__testing__/harness"

const FIELDS = { name: "Spring sale", subject: "Spring", body: "Hello there" }

async function setup() {
  const t = await twoChannels()
  const auditRows = () =>
    t.h.sqlite.write
      .prepare("SELECT action FROM audit_log WHERE action LIKE 'campaigns:%'")
      .all() as { action: string }[]
  return { ...t, auditRows }
}

async function wholesaleStaff(t: Awaited<ReturnType<typeof setup>>) {
  const email = "wholesale-cmp@example.com"
  const password = "wholesale-cmp-123"
  await createAdminUser(t.h.sqlite.write, {
    name: "Wholesale campaign staff",
    email,
    password,
    role: {
      code: "wholesale_cmp",
      permissions: ["customers:read", "customers:write"],
      channelId: (
        t.h.sqlite.write
          .prepare("SELECT id FROM channels WHERE public_id = 'chn_wholesale'")
          .get() as { id: number }
      ).id,
    },
    now: NOW,
  })
  const cookie = pair(cookieOf(await t.h.call("auth/login", { email, password })))
  return (path: string, input: unknown) =>
    t.send(path, input, { cookie, "x-openmers-channel": "wholesale" })
}

async function noPermissionAdmin(t: Awaited<ReturnType<typeof setup>>) {
  await createAdminUser(t.h.sqlite.write, {
    name: "No role",
    email: "norole-cmp@example.com",
    password: "norole-cmp-123",
    now: NOW,
  })
  const cookie = pair(
    cookieOf(
      await t.h.call("auth/login", { email: "norole-cmp@example.com", password: "norole-cmp-123" }),
    ),
  )
  return (path: string, input: unknown) => t.send(path, input, { cookie })
}

describe("admin campaigns routes", () => {
  it("unauthenticated answers 401 on every route", async () => {
    const t = await setup()
    for (const [path, input] of [
      ["campaigns/list", {}],
      ["campaigns/get", { publicId: "cmp_x" }],
      ["campaigns/create", FIELDS],
      ["campaigns/update", { publicId: "cmp_x", subject: "New" }],
      ["campaigns/delete", { publicId: "cmp_x" }],
      ["campaigns/duplicate", { publicId: "cmp_x" }],
      ["campaigns/queue", { publicId: "cmp_x" }],
      ["campaigns/preview", { publicId: "cmp_x" }],
    ] as const) {
      expect((await t.send(path, input)).status, path).toBe(401)
    }
  })

  it("an admin without customers permissions answers 403", async () => {
    const t = await setup()
    const noPerm = await noPermissionAdmin(t)
    for (const [path, input] of [
      ["campaigns/list", {}],
      ["campaigns/create", FIELDS],
      ["campaigns/delete", { publicId: "cmp_x" }],
      ["campaigns/queue", { publicId: "cmp_x" }],
    ] as const) {
      expect((await noPerm(path, input)).status, path).toBe(403)
    }
  })

  it("draft CRUD, duplicate, preview and queue happy path", async () => {
    const t = await setup()
    const created = await t.asOwner("campaigns/create", FIELDS)
    expect(created.status).toBe(200)
    const publicId = (created.body as { publicId: string }).publicId
    expect(publicId).toMatch(/^cmp_/)

    expect((await t.asOwner("campaigns/get", { publicId })).body).toMatchObject({
      publicId,
      status: "draft",
    })
    expect((await t.asOwner("campaigns/list", { q: "Spring" })).body).toMatchObject({
      items: [expect.objectContaining({ publicId })],
    })

    const updated = await t.asOwner("campaigns/update", { publicId, subject: "Bigger sale" })
    expect(updated.status).toBe(200)
    expect((updated.body as { subject: string }).subject).toBe("Bigger sale")

    const copy = await t.asOwner("campaigns/duplicate", { publicId })
    expect(copy.status).toBe(200)
    const copyId = (copy.body as { publicId: string }).publicId
    expect(copyId).not.toBe(publicId)
    expect((copy.body as { name: string }).name).toBe("Spring sale (copy)")

    expect((await t.asOwner("campaigns/preview", { publicId })).body).toEqual({
      count: 0,
      sample: [],
    })

    const queued = await t.asOwner("campaigns/queue", { publicId })
    expect(queued.status).toBe(200)
    expect(queued.body).toMatchObject({ queued: 0, campaign: { status: "queued" } })
    // A queued campaign can no longer be edited or deleted.
    expect((await t.asOwner("campaigns/update", { publicId, subject: "Nope" })).status).toBe(409)
    expect((await t.asOwner("campaigns/delete", { publicId })).status).toBe(409)

    expect((await t.asOwner("campaigns/delete", { publicId: copyId })).status).toBe(200)
    expect((await t.asOwner("campaigns/get", { publicId: copyId })).status).toBe(404)
  })

  it("channel-bound admin answers 403 on every route, even on its own channel", async () => {
    const t = await setup()
    const wholesale = await wholesaleStaff(t)
    const created = await t.asOwner("campaigns/create", FIELDS)
    const publicId = (created.body as { publicId: string }).publicId
    const before = t.auditRows().length
    // Recipients span every channel, so customers:read/write on wholesale alone is not enough.
    for (const [path, input] of [
      ["campaigns/list", {}],
      ["campaigns/get", { publicId }],
      ["campaigns/create", FIELDS],
      ["campaigns/update", { publicId, subject: "New" }],
      ["campaigns/delete", { publicId }],
      ["campaigns/duplicate", { publicId }],
      ["campaigns/queue", { publicId }],
      ["campaigns/preview", { publicId }],
    ] as const) {
      expect((await wholesale(path, input)).status, path).toBe(403)
    }
    expect(t.auditRows().length).toBe(before)
  })
})
