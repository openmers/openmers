import { createAdminUser } from "@openmers/test-utils"
import { afterEach, describe, expect, it } from "vitest"
import { channelId, twoChannels } from "../__testing__/twoChannels"
import { closeAll } from "../agent/__testing__/harness"
import { cookieOf, NOW, pair } from "../products/__testing__/harness"

afterEach(closeAll)

async function setup() {
  const t = await twoChannels()
  const { h, send } = t
  const wholesale = channelId(h, "chn_wholesale")
  const main = channelId(h, "chn_main")
  await createAdminUser(h.sqlite.write, {
    email: "wholesale-crm@example.com",
    password: "wholesale-crm-123",
    role: {
      code: "wholesale_crm",
      permissions: ["customers:read", "customers:write"],
      channelId: wholesale,
    },
    now: NOW,
  })
  const login = await h.call("auth/login", {
    email: "wholesale-crm@example.com",
    password: "wholesale-crm-123",
  })
  const cookie = pair(cookieOf(login))
  const asCrm = (path: string, input: unknown) =>
    send(`customers/${path}`, input, { cookie, "x-openmers-channel": "wholesale" })
  const customer = (publicId: string, channels: number[]) => {
    const { lastInsertRowid } = h.sqlite.write
      .prepare(
        `INSERT INTO customers (public_id, email, email_normalized, source, created_at, updated_at)
         VALUES (?, ?, ?, 'checkout', ?, ?)`,
      )
      .run(publicId, `${publicId}@example.com`, `${publicId}@example.com`, NOW, NOW)
    for (const channel of channels) {
      h.sqlite.write
        .prepare(
          "INSERT INTO customer_channels (customer_id, channel_id, created_at) VALUES (?, ?, ?)",
        )
        .run(lastInsertRowid, channel, NOW)
    }
  }
  const state = (publicId: string) =>
    (
      h.sqlite.write.prepare("SELECT state FROM customers WHERE public_id = ?").get(publicId) as {
        state: string
      }
    ).state
  return { ...t, asCrm, customer, state, wholesale, main }
}

describe("customers shared across channels", () => {
  it("refuses writes on a customer also linked to a channel the admin cannot manage", async () => {
    const { asCrm, asOwner, customer, state, wholesale, main } = await setup()
    customer("cus_shared", [wholesale, main])
    customer("cus_own", [wholesale])
    customer("cus_own_two", [wholesale])
    customer("cus_hidden", [main])

    for (const [path, input] of [
      ["disable", { id: "cus_shared" }],
      ["enable", { id: "cus_shared" }],
      ["anonymize", { id: "cus_shared" }],
      ["setLegalHold", { id: "cus_shared", on: true }],
      ["merge", { keepId: "cus_own", mergeId: "cus_shared" }],
      ["merge", { keepId: "cus_shared", mergeId: "cus_own" }],
    ] as const) {
      const r = await asCrm(path, input)
      expect(r.status, path).toBe(403)
      expect(r.body.message).toBe("customer also belongs to channels you cannot manage")
    }
    expect(state("cus_shared")).toBe("active")

    expect((await asCrm("disable", { id: "cus_hidden" })).status).toBe(404)
    expect((await asCrm("merge", { keepId: "cus_own", mergeId: "cus_hidden" })).status).toBe(404)
    expect((await asCrm("disable", { id: "cus_own" })).status).toBe(200)
    expect(state("cus_own")).toBe("disabled")
    expect((await asCrm("merge", { keepId: "cus_own_two", mergeId: "cus_own" })).status).not.toBe(
      403,
    )
    expect((await asOwner("customers/disable", { id: "cus_shared" })).status).toBe(200)
  })
})
