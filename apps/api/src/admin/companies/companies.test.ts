import { createAdminUser } from "@openmers/test-utils"
import { describe, expect, it } from "vitest"
import { channelId, twoChannels } from "../__testing__/twoChannels"
import { cookieOf, NOW, pair } from "../products/__testing__/harness"

describe("admin companies global access", () => {
  it("returns 403 to a channel-bound admin even with the customers permission", async () => {
    const t = await twoChannels()
    const email = "company-staff@example.com"
    const password = "company-staff-1"
    await createAdminUser(t.h.sqlite.write, {
      name: "Company staff",
      email,
      password,
      role: {
        code: "company_staff",
        permissions: ["customers:read", "customers:write"],
        channelId: channelId(t.h, "chn_wholesale"),
      },
      now: NOW,
    })
    const cookie = pair(cookieOf(await t.h.call("auth/login", { email, password })))
    const bound = (path: string, input: unknown) =>
      t.send(path, input, { cookie, "x-openmers-channel": "wholesale" })

    expect((await bound("companies/list", {})).status).toBe(403)
    expect((await bound("companies/create", { name: "Example Co" })).status).toBe(403)
    const created = await t.asOwner("companies/create", { name: "Example Co" })
    expect(created.status).toBe(200)
    const companyId = (created.body as { id: string }).id
    const address = {
      type: "shipping",
      addressLine1: "1 Main Street",
      city: "Istanbul",
      country: "TR",
    }
    expect((await bound("companies/addAddress", { id: companyId, ...address })).status).toBe(403)
    expect(
      (await bound("companies/updateAddress", { id: companyId, addressId: "cad_x", ...address }))
        .status,
    ).toBe(403)
    expect(
      (await bound("companies/removeAddress", { id: companyId, addressId: "cad_x" })).status,
    ).toBe(403)
    const list = await t.asOwner("companies/list", {})
    expect(list.status).toBe(200)
    expect(list.body).toMatchObject({ items: [{ id: expect.stringMatching(/^com_/) }] })
  })
})
