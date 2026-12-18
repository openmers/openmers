import { createAdminUser } from "@openmers/test-utils"
import { describe, expect, it } from "vitest"
import { twoChannels } from "../__testing__/twoChannels"
import { cookieOf, NOW, pair } from "../products/__testing__/harness"

type AuditRow = {
  action: string
  actor_type: string
  entity_public_id: string
  before: string | null
  after: string | null
}

async function setup() {
  const t = await twoChannels()
  const rows = (action: string) =>
    t.h.sqlite.write
      .prepare(
        "SELECT action, actor_type, entity_public_id, before, after FROM audit_log WHERE action = ?",
      )
      .all(action) as AuditRow[]
  return { ...t, rows }
}

async function wholesaleStaff(t: Awaited<ReturnType<typeof setup>>) {
  const email = "wholesale-gift@example.com"
  const password = "wholesale-gift-123"
  await createAdminUser(t.h.sqlite.write, {
    name: "Wholesale gift staff",
    email,
    password,
    role: {
      code: "wholesale_gift",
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
    email: "norole-gift@example.com",
    password: "norole-gift-123",
    now: NOW,
  })
  const cookie = pair(
    cookieOf(
      await t.h.call("auth/login", {
        email: "norole-gift@example.com",
        password: "norole-gift-123",
      }),
    ),
  )
  return (path: string, input: unknown) => t.send(path, input, { cookie })
}

describe("admin gift cards routes", () => {
  it("unauthenticated answers 401 on every route", async () => {
    const t = await setup()
    expect((await t.send("giftCards/create", { amount: 1000 })).status).toBe(401)
    expect((await t.send("giftCards/list", {})).status).toBe(401)
    expect((await t.send("giftCards/void", { id: "gft_x" })).status).toBe(401)
  })

  it("an admin without customers permissions answers 403", async () => {
    const t = await setup()
    const noPerm = await noPermissionAdmin(t)
    expect((await noPerm("giftCards/create", { amount: 1000 })).status).toBe(403)
    expect((await noPerm("giftCards/list", {})).status).toBe(403)
    expect((await noPerm("giftCards/void", { id: "gft_x" })).status).toBe(403)
  })

  it("create/list/void are channel-scoped and write audit rows", async () => {
    const t = await setup()
    const created = await t.asOwner("giftCards/create", { amount: 2500, currency: "usd" })
    expect(created.status).toBe(200)
    const body = created.body as { code: string; giftCard: { publicId: string; currency: string } }
    expect(body.giftCard.currency).toBe("USD")
    const publicId = body.giftCard.publicId
    expect(publicId).toMatch(/^gft_/)

    const [createdAudit] = t.rows("giftCards:create")
    expect(createdAudit).toMatchObject({
      actor_type: "admin",
      entity_public_id: publicId,
    })
    expect(JSON.parse(createdAudit?.after ?? "")).toMatchObject({ publicId, amount: 2500 })
    expect(createdAudit?.after).not.toContain(body.code)

    const listed = await t.asOwner("giftCards/list", {})
    expect(listed.status).toBe(200)
    expect((listed.body as { items: { publicId: string }[] }).items).toEqual([
      expect.objectContaining({ publicId }),
    ])

    // Channel-bound admin on wholesale: sees none of the main channel's cards and cannot void them.
    const wholesale = await wholesaleStaff(t)
    const foreignList = await wholesale("giftCards/list", {})
    expect(foreignList.status).toBe(200)
    expect((foreignList.body as { items: unknown[] }).items).toEqual([])
    expect((await wholesale("giftCards/void", { id: publicId })).status).toBe(404)

    // A card created in wholesale stays there.
    const own = await wholesale("giftCards/create", { amount: 500 })
    expect(own.status).toBe(200)
    const ownId = (own.body as { giftCard: { publicId: string } }).giftCard.publicId
    expect((await t.asOwner("giftCards/list", {})).body).toMatchObject({
      items: [expect.objectContaining({ publicId })],
    })
    expect((await wholesale("giftCards/list", {})).body).toMatchObject({
      items: [expect.objectContaining({ publicId: ownId })],
    })

    const voided = await t.asOwner("giftCards/void", { id: publicId })
    expect(voided.status).toBe(200)
    expect((voided.body as { giftCard: { status: string } }).giftCard.status).toBe("void")
    const [voidAudit] = t.rows("giftCards:void")
    expect(voidAudit).toMatchObject({ actor_type: "admin", entity_public_id: publicId })
    expect(JSON.parse(voidAudit?.before ?? "")).toEqual({ status: "active" })
    expect(JSON.parse(voidAudit?.after ?? "")).toEqual({ status: "void" })

    // Already void: conflict, no second audit row, and the other channel's admin gets 404.
    expect((await t.asOwner("giftCards/void", { id: publicId })).status).toBe(409)
    expect(t.rows("giftCards:void")).toHaveLength(1)
    expect((await wholesale("giftCards/void", { id: publicId })).status).toBe(404)

    // Channel-bound admin has no permission on the main channel.
    expect(
      (await t.send("giftCards/list", {}, { cookie: t.b, "x-openmers-channel": "main" })).status,
    ).toBe(403)
  })
})
