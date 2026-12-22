import { createAdminUser } from "@openmers/test-utils"
import { describe, expect, it } from "vitest"
import { rpcTestClient } from "../../rpc/__testing__/hc"
import { channelId, twoChannels } from "../__testing__/twoChannels"
import { cookieOf, HOST, NOW, pair } from "../products/__testing__/harness"

const OPTIONAL = {
  company: "optional",
  addressLine2: "optional",
  phone: "optional",
  district: "optional",
  state: "optional",
  postalCode: "optional",
  taxId: "optional",
}

type AuditRow = {
  action: string
  actor_type: string
  entity_public_id: string
  channel_id: number | null
  before: string | null
  after: string | null
}

describe("admin checkout field settings", () => {
  it("no session 401, settings:read may read, settings:write is required to update", async () => {
    const t = await twoChannels()
    const anonymous = rpcTestClient(t.h.app, HOST).admin.checkout
    expect((await anonymous.fields.get.$post({ json: {} })).status).toBe(401)
    expect((await anonymous.fields.update.$post({ json: { phone: "required" } })).status).toBe(401)

    await createAdminUser(t.h.sqlite.write, {
      publicId: "adm_checkout_reader",
      name: "Reader",
      email: "checkout-reader@example.com",
      password: "checkout-reader-123",
      role: {
        code: "checkout_reader",
        permissions: ["settings:read"],
        channelId: channelId(t.h, "chn_wholesale"),
      },
      now: NOW,
    })
    const login = await t.h.call("auth/login", {
      email: "checkout-reader@example.com",
      password: "checkout-reader-123",
    })
    const checkout = rpcTestClient(t.h.app, HOST, pair(cookieOf(login)), {
      "x-openmers-channel": "wholesale",
    }).admin.checkout
    expect((await checkout.fields.get.$post({ json: {} })).status).toBe(200)
    expect((await checkout.fields.update.$post({ json: { phone: "required" } })).status).toBe(403)
  })

  it("reads and writes the request channel only; the other channel keeps its defaults", async () => {
    const t = await twoChannels()
    expect((await t.asB("checkout/fields/get", {})).body).toEqual(OPTIONAL)

    const updated = await t.asB("checkout/fields/update", { company: "required", phone: "hidden" })
    expect(updated.status).toBe(200)
    expect(updated.body).toEqual({ ...OPTIONAL, company: "required", phone: "hidden" })

    // Partial patch merges over saved values in the same channel.
    const narrowed = await t.asB("checkout/fields/update", { state: "required" })
    expect(narrowed.body).toEqual({
      ...OPTIONAL,
      company: "required",
      phone: "hidden",
      state: "required",
    })
    expect((await t.asB("checkout/fields/get", {})).body).toEqual(narrowed.body)

    // The main channel (no channel header) is unaffected.
    const main = await t.asOwner("checkout/fields/get", {})
    expect(main.status).toBe(200)
    expect(main.body).toEqual(OPTIONAL)
  })

  it("update writes one channel-scoped settings audit row; get writes none", async () => {
    const t = await twoChannels()
    const rows = () =>
      t.h.sqlite.write
        .prepare(
          `SELECT action, actor_type, entity_public_id, channel_id, before, after
           FROM audit_log WHERE action = 'settings:write'`,
        )
        .all() as AuditRow[]

    expect((await t.asB("checkout/fields/get", {})).status).toBe(200)
    expect(rows()).toEqual([])

    const wholesaleId = channelId(t.h, "chn_wholesale")
    expect((await t.asB("checkout/fields/update", { company: "required" })).status).toBe(200)
    const audit = rows()
    expect(audit).toHaveLength(1)
    const [row] = audit
    expect(row).toMatchObject({
      action: "settings:write",
      actor_type: "admin",
      entity_public_id: `channel:${wholesaleId}:checkout.fields`,
      channel_id: wholesaleId,
    })
    expect(JSON.parse(row?.after ?? "{}")).toMatchObject({
      scope: "channel",
      scopeId: wholesaleId,
      key: "checkout.fields",
      value: { ...OPTIONAL, company: "required", phone: "***" },
    })
  })
})
