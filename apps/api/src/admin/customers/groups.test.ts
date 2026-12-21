import { createAdminUser } from "@openmers/test-utils"
import { afterEach, describe, expect, it } from "vitest"
import { closeAll } from "../agent/__testing__/harness"
import { cookieOf, NOW, pair } from "../products/__testing__/harness"
import { group, setup } from "./__testing__/groups"

afterEach(closeAll)

const rule = { all: [{ field: "source", op: "in", value: ["checkout"] }] }
const ids = (body: Record<string, unknown>) =>
  (body.sample as { id: string }[]).map((c) => c.id).sort()

describe("customer groups previewRule", () => {
  it("previews only customers of the request channel", async () => {
    const { asCrm, asOwner } = await setup()
    const crm = await asCrm("groups/previewRule", { rule })
    expect(crm.status).toBe(200)
    expect(crm.body.count).toBe(2)
    expect(ids(crm.body)).toEqual(["cus_own", "cus_shared"])

    const owner = await asOwner("customers/groups/previewRule", { rule })
    expect(owner.body.count).toBe(2)
    expect(ids(owner.body)).toEqual(["cus_hidden", "cus_shared"])
  })

  it("refuses a channel-bound admin on another channel and an admin without customers:read", async () => {
    const { h, send, asB } = await setup()
    const login = await h.call("auth/login", {
      email: "wholesale-crm@example.com",
      password: "wholesale-crm-123",
    })
    const other = await send(
      "customers/groups/previewRule",
      { rule },
      { cookie: pair(cookieOf(login)), "x-openmers-channel": "main" },
    )
    expect(other.status).toBe(403)
    expect(other.body.count).toBeUndefined()
    expect((await asB("customers/groups/previewRule", { rule })).status).toBe(403)
  })

  it("narrows the preview to the record policy", async () => {
    const t = await setup()
    t.h.sqlite.write
      .prepare(
        `INSERT INTO access_policies
           (public_id, name, role_id, admin_id, resource, condition, active, created_at, updated_at)
         VALUES ('pol_customer_scope', 'test', NULL, ?, 'customers', ?, 1, ?, ?)`,
      )
      .run(t.crmId, JSON.stringify({ assigned_to: t.crmId }), NOW, NOW)
    const r = await t.asCrm("groups/previewRule", { rule })
    expect(r.body.count).toBe(1)
    expect(ids(r.body)).toEqual(["cus_own"])
  })

  it("rejects an invalid rule", async () => {
    const { asCrm } = await setup()
    const r = await asCrm("groups/previewRule", { rule: { all: [{ field: "nope" }] } })
    expect(r.status).toBe(400)
  })
})

describe("manual customer groups", () => {
  it("lists groups with member counts and members narrowed to channel and record policy", async () => {
    const t = await setup()
    const id = await group(t)
    for (const customerId of ["cus_own", "cus_shared", "cus_hidden"]) {
      expect((await t.asOwner("customers/groups/members/add", { id, customerId })).status).toBe(200)
    }
    const crm = await t.asCrm("groups/list", {})
    expect(crm.body.items).toMatchObject([{ id, name: "VIP", memberCount: 2 }])
    const owner = await t.asOwner("customers/groups/list", {})
    expect(owner.body.items).toMatchObject([{ id, memberCount: 2 }])

    const crmMembers = await t.asCrm("groups/members/list", { id, limit: 2 })
    expect(crmMembers.status).toBe(200)
    expect((crmMembers.body.items as { id: string }[]).map((c) => c.id).sort()).toEqual([
      "cus_own",
      "cus_shared",
    ])
    expect(crmMembers.body.nextCursor).toBeNull()
    // A group with members deletes by removing the membership rows in the same atomic write.
    expect((await t.asOwner("customers/groups/delete", { id })).body.changed).toBe(true)
  })

  it("refuses to see, add or remove a customer outside the admin's scope", async () => {
    const t = await setup()
    const id = await group(t)
    expect((await t.asCrm("groups/members/add", { id, customerId: "cus_hidden" })).status).toBe(404)
    const shared = await t.asCrm("groups/members/add", { id, customerId: "cus_shared" })
    expect(shared.status).toBe(403)
    const plain = await t.asOwner("customers/groups/create", {
      name: "Plain",
      affectsCommerce: false,
    })
    const plainId = plain.body.id as string
    expect(
      (await t.asCrm("groups/members/add", { id: plainId, customerId: "cus_own" })).status,
    ).toBe(200)
    expect((await t.asCrm("groups/members/remove", { id, customerId: "cus_hidden" })).status).toBe(
      404,
    )
    expect(
      (await t.asCrm("groups/members/remove", { id: plainId, customerId: "cus_own" })).status,
    ).toBe(200)
  })

  it("refuses a scoped admin adding to a commerce group but not a plain one", async () => {
    const t = await setup()
    const commerce = await group(t)
    const plain = (
      await t.asOwner("customers/groups/create", { name: "Plain", affectsCommerce: false })
    ).body.id as string
    expect(
      (await t.asCrm("groups/members/add", { id: commerce, customerId: "cus_own" })).status,
    ).toBe(403)
    expect((await t.asCrm("groups/members/add", { id: plain, customerId: "cus_own" })).status).toBe(
      200,
    )
  })

  it("refuses a scoped admin removing from a commerce group but not a plain one", async () => {
    const t = await setup()
    const commerce = await group(t)
    const plain = (
      await t.asOwner("customers/groups/create", { name: "Plain", affectsCommerce: false })
    ).body.id as string
    for (const id of [commerce, plain]) {
      await t.asOwner("customers/groups/members/add", { id, customerId: "cus_own" })
    }
    expect(
      (await t.asCrm("groups/members/remove", { id: commerce, customerId: "cus_own" })).status,
    ).toBe(403)
    expect(
      (await t.asCrm("groups/members/remove", { id: plain, customerId: "cus_own" })).status,
    ).toBe(200)
  })

  it("refuses rename and delete for a channel-bound admin", async () => {
    const t = await setup()
    const id = await group(t)
    expect((await t.asCrm("groups/rename", { id, name: "B2B" })).status).toBe(403)
    expect((await t.asCrm("groups/delete", { id })).status).toBe(403)
    expect((await t.asOwner("customers/groups/rename", { id, name: "B2B" })).body.changed).toBe(
      true,
    )
    expect((await t.asOwner("customers/groups/delete", { id })).body.changed).toBe(true)
  })

  it("refuses create, rename and delete for a record-restricted admin with global channel access", async () => {
    const t = await setup()
    const id = await group(t)
    const restricted = await createAdminUser(t.h.sqlite.write, {
      email: "scope-crm@example.com",
      password: "scope-crm-123",
      role: {
        code: "scope_crm",
        permissions: ["customers:read", "customers:write"],
        channelId: null,
      },
      now: NOW,
    })
    t.h.sqlite.write
      .prepare(
        `INSERT INTO access_policies
           (public_id, name, role_id, admin_id, resource, condition, active, created_at, updated_at)
         VALUES ('pol_group_scope', 'test', NULL, ?, 'customers', ?, 1, ?, ?)`,
      )
      .run(restricted.id, JSON.stringify({ assigned_to: restricted.id }), NOW, NOW)
    const cookie = pair(
      cookieOf(
        await t.h.call("auth/login", {
          email: "scope-crm@example.com",
          password: "scope-crm-123",
        }),
      ),
    )
    const call = (path: string, input: unknown) =>
      t.send(`customers/groups/${path}`, input, { cookie })
    expect((await call("create", { name: "Nope", affectsCommerce: false })).status).toBe(403)
    expect((await call("rename", { id, name: "Nope" })).status).toBe(403)
    expect((await call("delete", { id })).status).toBe(403)
  })

  it("edits a manual group's name or description", async () => {
    const t = await setup()
    const id = await group(t)
    const rename = (input: Record<string, unknown>) =>
      t.asOwner("customers/groups/rename", { id, ...input })
    expect((await rename({ name: "Key" })).body.changed).toBe(true)
    expect((await rename({ description: "Wholesale buyers" })).body.changed).toBe(true)
    expect((await t.asOwner("customers/groups/list", {})).body.items).toMatchObject([
      { id, name: "Key", description: "Wholesale buyers" },
    ])
    expect((await rename({ description: null })).body.changed).toBe(true)
    expect((await t.asOwner("customers/groups/list", {})).body.items).toMatchObject([
      { id, description: null },
    ])
  })
})
