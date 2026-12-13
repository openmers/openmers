import { createAdminUser } from "@openmers/test-utils"
import { channelId, twoChannels } from "../../__testing__/twoChannels"
import { cookieOf, NOW, pair } from "../../products/__testing__/harness"

/**
 * Two channels plus a CRM admin bound to the wholesale channel (`extra` adds permissions); `customer`
 * seeds linked rows, `crmCall` reaches any admin route as that admin.
 */
export async function crmSetup(extra: string[] = []) {
  const t = await twoChannels()
  const { h, send } = t
  const wholesale = channelId(h, "chn_wholesale")
  const main = channelId(h, "chn_main")
  const crm = await createAdminUser(h.sqlite.write, {
    email: "wholesale-crm@example.com",
    password: "wholesale-crm-123",
    role: {
      code: "wholesale_crm",
      permissions: ["customers:read", "customers:write", "customers:read_pii", ...extra],
      channelId: wholesale,
    },
    now: NOW,
  })
  const login = await h.call("auth/login", {
    email: "wholesale-crm@example.com",
    password: "wholesale-crm-123",
  })
  const cookie = pair(cookieOf(login))
  const crmCall = (path: string, input: unknown) =>
    send(path, input, { cookie, "x-openmers-channel": "wholesale" })
  const asCrm = (path: string, input: unknown) => crmCall(`customers/${path}`, input)
  const customer = (
    publicId: string,
    channels: number[],
    assignedAdminId: number | null = null,
  ) => {
    const { lastInsertRowid } = h.sqlite.write
      .prepare(
        `INSERT INTO customers (public_id, email, email_normalized, source, assigned_admin_id, created_at, updated_at)
         VALUES (?, ?, ?, 'checkout', ?, ?, ?)`,
      )
      .run(
        publicId,
        `${publicId}@example.com`,
        `${publicId}@example.com`,
        assignedAdminId,
        NOW,
        NOW,
      )
    for (const channel of channels) {
      h.sqlite.write
        .prepare(
          "INSERT INTO customer_channels (customer_id, channel_id, created_at) VALUES (?, ?, ?)",
        )
        .run(lastInsertRowid, channel, NOW)
    }
    return Number(lastInsertRowid)
  }
  const state = (publicId: string) =>
    (
      h.sqlite.write.prepare("SELECT state FROM customers WHERE public_id = ?").get(publicId) as {
        state: string
      }
    ).state
  return { ...t, asCrm, crmCall, customer, state, wholesale, main, crmId: crm.id }
}
