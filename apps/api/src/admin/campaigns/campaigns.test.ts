import { createAdminUser } from "@openmers/test-utils"
import { describe, expect, it } from "vitest"
import { twoChannels } from "../__testing__/twoChannels"
import { cookieOf, NOW, pair } from "../products/__testing__/harness"

const FIELDS = {
  name: "Spring sale",
  subject: "Spring",
  blocks: [{ type: "text", html: "Hello there" }],
}

const setup = twoChannels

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
      ["campaigns/testSend", { publicId: "cmp_x" }],
      ["campaigns/audience", { group: null }],
      ["messageTemplates/render", { blocks: [] }],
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

    expect((await t.asOwner("campaigns/audience", { group: null })).body).toEqual({
      count: 0,
      sample: [],
    })
    expect((await t.asOwner("campaigns/audience", { group: "grp_none" })).status).toBe(404)
    const drawn = await t.asOwner("messageTemplates/render", {
      blocks: [{ type: "text", html: "<p>Hi</p><script>1</script>" }],
    })
    expect((drawn.body as { html: string }).html).toContain("<p>Hi</p>")
    expect((drawn.body as { html: string }).html).not.toContain("<script")

    // No e-mail service in this harness: the send does not start, the draft stays.
    expect((await t.asOwner("campaigns/queue", { publicId })).status).toBe(409)
    expect((await t.asOwner("campaigns/testSend", { publicId })).status).toBe(409)
    expect((await t.asOwner("campaigns/get", { publicId })).body).toMatchObject({ status: "draft" })

    expect((await t.asOwner("campaigns/delete", { publicId: copyId })).status).toBe(200)
    expect((await t.asOwner("campaigns/get", { publicId: copyId })).status).toBe(404)
  })

  it("a channel-bound admin has its own shop's campaigns only", async () => {
    const t = await setup()
    const wholesale = await wholesaleStaff(t)
    const created = await t.asOwner("campaigns/create", FIELDS)
    const publicId = (created.body as { publicId: string }).publicId
    expect((await wholesale("campaigns/list", {})).body).toEqual({ items: [] })
    for (const [path, input] of [
      ["campaigns/get", { publicId }],
      ["campaigns/update", { publicId, subject: "New" }],
      ["campaigns/delete", { publicId }],
      ["campaigns/duplicate", { publicId }],
      ["campaigns/queue", { publicId }],
      ["campaigns/testSend", { publicId }],
      ["campaigns/preview", { publicId }],
    ] as const) {
      expect((await wholesale(path, input)).status, path).toBe(404)
    }
    expect((await wholesale("campaigns/create", FIELDS)).status).toBe(200)
    expect((await wholesale("campaigns/list", {})).body).toMatchObject({ items: [FIELDS] })
  })
})
