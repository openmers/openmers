import { describe, expect, it } from "vitest"
import { NOW, setup } from "../merge/__testing__/seed"
import { createAdminCustomer } from "./createCustomer"

const createdBy = (s: Awaited<ReturnType<typeof setup>>, publicId: string) =>
  s.conn.prepare("SELECT created_by FROM customers WHERE public_id = ?").pluck().get(publicId)

describe("createAdminCustomer", () => {
  it("stores the acting admin id in created_by", async () => {
    const s = await setup()
    const { publicId } = await createAdminCustomer(
      {
        platform: s.platform,
        now: NOW,
        requestId: "req-create-admin",
        actor: { type: "admin", id: s.adminId, permissions: new Set(["customers:write"]) },
      },
      { email: "by-admin@example.com", channelId: s.channelId },
    )
    expect(createdBy(s, publicId)).toBe(s.adminId)
  })

  it("leaves created_by null when the actor has no admin id", async () => {
    const s = await setup()
    const { publicId } = await createAdminCustomer(
      {
        platform: s.platform,
        now: NOW,
        requestId: "req-create-api-key",
        actor: { type: "apiKey", id: 999, permissions: new Set(["customers:write"]) },
      },
      { email: "by-key@example.com", channelId: s.channelId },
    )
    expect(createdBy(s, publicId)).toBeNull()
  })
})
