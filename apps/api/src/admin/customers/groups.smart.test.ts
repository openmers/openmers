import { createAdminUser } from "@openmers/test-utils"
import { afterEach, describe, expect, it } from "vitest"
import { closeAll } from "../agent/__testing__/harness"
import { cookieOf, NOW, pair } from "../products/__testing__/harness"
import { crmSetup } from "./__testing__/crm"

afterEach(closeAll)

const rule = { all: [{ field: "source", op: "in", value: ["checkout"] }] }

async function setup() {
  const t = await crmSetup()
  t.customer("cus_own", [t.wholesale], t.crmId)
  t.customer("cus_shared", [t.wholesale, t.main])
  t.customer("cus_hidden", [t.main])
  return t
}

describe("smart customer groups", () => {
  it("saves a rule, lists it with the preview count, and edits the rule", async () => {
    const t = await setup()
    const created = await t.asOwner("customers/groups/smartCreate", {
      name: "Buyers",
      rule,
    })
    expect(created.status).toBe(200)
    const id = created.body.id as string

    const owner = await t.asOwner("customers/groups/smartList", {})
    expect(owner.body.items).toMatchObject([
      { id, name: "Buyers", rule, ruleVersion: 0, affectsCommerce: false, memberCount: 2 },
    ])

    const crm = await t.asCrm("groups/smartList", {})
    expect(crm.body.items).toMatchObject([{ id, memberCount: 2 }])

    const updated = await t.asOwner("customers/groups/smartUpdate", {
      id,
      name: "VIP buyers",
      rule: { all: [{ field: "source", op: "in", value: ["admin"] }] },
    })
    expect(updated.body.changed).toBe(true)
    const after = await t.asOwner("customers/groups/smartList", {})
    expect(after.body.items).toMatchObject([
      { id, name: "VIP buyers", ruleVersion: 1, memberCount: 0 },
    ])
  })

  it("narrows the preview count to the admin's record policy", async () => {
    const t = await setup()
    const created = await t.asOwner("customers/groups/smartCreate", { name: "Buyers", rule })
    t.h.sqlite.write
      .prepare(
        `INSERT INTO access_policies
           (public_id, name, role_id, admin_id, resource, condition, active, created_at, updated_at)
         VALUES ('pol_smart_scope', 'test', NULL, ?, 'customers', ?, 1, ?, ?)`,
      )
      .run(t.crmId, JSON.stringify({ assigned_to: t.crmId }), NOW, NOW)
    const crm = await t.asCrm("groups/smartList", {})
    expect(crm.body.items).toMatchObject([{ id: created.body.id, memberCount: 1 }])
  })

  it("refuses writes for a channel-bound or record-scoped admin", async () => {
    const t = await setup()
    expect((await t.asCrm("groups/smartCreate", { name: "No", rule })).status).toBe(403)

    const restricted = await createAdminUser(t.h.sqlite.write, {
      email: "smart-scope@example.com",
      password: "smart-scope-123",
      role: {
        code: "smart_scope",
        permissions: ["customers:read", "customers:write"],
        channelId: null,
      },
      now: NOW,
    })
    t.h.sqlite.write
      .prepare(
        `INSERT INTO access_policies
           (public_id, name, role_id, admin_id, resource, condition, active, created_at, updated_at)
         VALUES ('pol_smart_write', 'test', NULL, ?, 'customers', ?, 1, ?, ?)`,
      )
      .run(restricted.id, JSON.stringify({ assigned_to: restricted.id }), NOW, NOW)
    const cookie = pair(
      cookieOf(
        await t.h.call("auth/login", {
          email: "smart-scope@example.com",
          password: "smart-scope-123",
        }),
      ),
    )
    const call = (path: string, input: unknown) =>
      t.send(`customers/groups/${path}`, input, { cookie })
    expect((await call("smartCreate", { name: "No", rule })).status).toBe(403)
  })

  it("rejects an invalid rule and rule-based membership edits", async () => {
    const t = await setup()
    expect(
      (await t.asOwner("customers/groups/smartCreate", { name: "Bad", rule: { all: [{}] } }))
        .status,
    ).toBe(400)
    const created = await t.asOwner("customers/groups/smartCreate", { name: "Buyers", rule })
    const id = created.body.id as string
    expect(
      (await t.asOwner("customers/groups/members/add", { id, customerId: "cus_own" })).status,
    ).toBe(400)
  })

  it("refuses to delete a smart group that a price list or policy references", async () => {
    const t = await setup()
    const price = await t.asOwner("customers/groups/smartCreate", { name: "Price", rule })
    const policy = await t.asOwner("customers/groups/smartCreate", { name: "Policy", rule })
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
           VALUES ('plist_smart', 'P', ?, 'EUR', 'sale', 1, 0, 'active', ?, ?)`,
        )
        .run(t.main, NOW, NOW).lastInsertRowid,
    )
    t.h.sqlite.write
      .prepare(
        "INSERT INTO price_list_targets (price_list_id, customer_group_id, created_at) VALUES (?, ?, ?)",
      )
      .run(priceList, groupId(price.body.id as string), NOW)
    t.h.sqlite.write
      .prepare(
        `INSERT INTO access_policies
           (public_id, name, role_id, admin_id, resource, condition, active, created_at, updated_at)
         VALUES ('pol_smart_ref', 'test', NULL, ?, 'customers', ?, 1, ?, ?)`,
      )
      .run(t.crmId, JSON.stringify({ group_id: groupId(policy.body.id as string) }), NOW, NOW)

    const blockedByPrice = await t.asOwner("customers/groups/smartDelete", {
      id: price.body.id,
    })
    expect(blockedByPrice.status).toBe(409)
    expect(String(blockedByPrice.body.message)).toContain("price list")
    const blockedByPolicy = await t.asOwner("customers/groups/smartDelete", {
      id: policy.body.id,
    })
    expect(blockedByPolicy.status).toBe(409)
    expect(String(blockedByPolicy.body.message)).toContain("policy")
  })

  it("deletes an unreferenced smart group", async () => {
    const t = await setup()
    const created = await t.asOwner("customers/groups/smartCreate", { name: "Buyers", rule })
    const deleted = await t.asOwner("customers/groups/smartDelete", { id: created.body.id })
    expect(deleted.body.changed).toBe(true)
    expect((await t.asOwner("customers/groups/smartList", {})).body.items).toEqual([])
  })
})
