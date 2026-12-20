import { createAdminUser } from "@openmers/test-utils"
import { afterEach, describe, expect, it } from "vitest"
import { closeAll } from "../agent/__testing__/harness"
import { cookieOf, NOW, pair } from "../products/__testing__/harness"
import { crmSetup } from "./__testing__/crm"

afterEach(closeAll)

const rule = { all: [{ field: "source", op: "in", value: ["checkout"] }] }
const ids = (body: Record<string, unknown>) =>
  (body.sample as { id: string }[]).map((c) => c.id).sort()

async function setup() {
  const t = await crmSetup()
  t.customer("cus_own", [t.wholesale], t.crmId)
  t.customer("cus_shared", [t.wholesale, t.main])
  t.customer("cus_hidden", [t.main])
  return t
}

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
  async function group(t: Awaited<ReturnType<typeof setup>>, name = "VIP") {
    const created = await t.asOwner("customers/groups/create", { name, affectsCommerce: true })
    expect(created.status).toBe(200)
    return created.body.id as string
  }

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
    expect((await t.asCrm("groups/members/add", { id, customerId: "cus_own" })).status).toBe(200)
    expect((await t.asCrm("groups/members/remove", { id, customerId: "cus_hidden" })).status).toBe(
      404,
    )
    expect((await t.asCrm("groups/members/remove", { id, customerId: "cus_own" })).status).toBe(200)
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

  it("refuses to delete a group referenced by a price list, tax rate or promotion", async () => {
    const t = await setup()
    const priceGroup = await group(t, "Price")
    const taxGroup = await group(t, "Tax")
    const promoGroup = await group(t, "Promo")
    const policyGroup = await group(t, "Policy")
    const groupId = (publicId: string) =>
      (
        t.h.sqlite.write
          .prepare("SELECT id FROM customer_groups WHERE public_id = ?")
          .get(publicId) as { id: number }
      ).id
    const priceList = Number(
      t.h.sqlite.write
        .prepare(
          `INSERT INTO price_lists (public_id, name, channel_id, currency, type, priority,
             includes_tax, status, created_at, updated_at)
           VALUES ('plist_group', 'P', ?, 'EUR', 'sale', 1, 0, 'active', ?, ?)`,
        )
        .run(t.main, NOW, NOW).lastInsertRowid,
    )
    t.h.sqlite.write
      .prepare(
        "INSERT INTO price_list_targets (price_list_id, customer_group_id, created_at) VALUES (?, ?, ?)",
      )
      .run(priceList, groupId(priceGroup), NOW)
    const zone = Number(
      t.h.sqlite.write
        .prepare(
          "INSERT INTO zones (public_id, name, created_at, updated_at) VALUES ('zon_group', 'Z', ?, ?)",
        )
        .run(NOW, NOW).lastInsertRowid,
    )
    const category = Number(
      (
        t.h.sqlite.write.prepare("SELECT id FROM tax_categories WHERE code = 'standard'").get() as
          | { id: number }
          | undefined
      )?.id ?? 0,
    )
    t.h.sqlite.write
      .prepare(
        `INSERT INTO tax_rates (public_id, zone_id, tax_category_id, customer_group_id, rate_bp,
           created_at, updated_at) VALUES ('txr_group', ?, ?, ?, 0, ?, ?)`,
      )
      .run(zone, category, groupId(taxGroup), NOW, NOW)
    t.h.sqlite.write
      .prepare(
        `INSERT INTO promotions (public_id, name, enabled, priority, conditions, actions, stackable,
           created_at, updated_at)
         VALUES ('prm_group', 'P', 1, 0, ?, '[{"code":"linePercent","args":{"bp":1000}}]', 1, ?, ?)`,
      )
      .run(
        JSON.stringify([{ code: "customerGroup", args: { groupIds: [groupId(promoGroup)] } }]),
        NOW,
        NOW,
      )
    t.h.sqlite.write
      .prepare(
        `INSERT INTO access_policies
           (public_id, name, role_id, admin_id, resource, condition, active, created_at, updated_at)
         VALUES ('pol_group_ref', 'test', NULL, ?, 'customers', ?, 1, ?, ?)`,
      )
      .run(t.crmId, JSON.stringify({ group_id: groupId(policyGroup) }), NOW, NOW)
    for (const [id, word] of [
      [priceGroup, "price list"],
      [taxGroup, "tax rate"],
      [promoGroup, "promotion"],
      [policyGroup, "policy"],
    ] as const) {
      const result = await t.asOwner("customers/groups/delete", { id })
      expect(result.status).toBe(409)
      expect(String(result.body.message)).toContain(word)
    }
  })
})
