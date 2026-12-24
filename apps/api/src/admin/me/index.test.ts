import { describe, expect, it } from "vitest"
import { twoChannels } from "../__testing__/twoChannels"
import { OWNER } from "../products/__testing__/harness"

describe("admin me route", () => {
  it("answers 401 UNAUTHENTICATED without a session and 401 for a forged cookie", async () => {
    const t = await twoChannels()
    const anonymous = await t.send("me", {})
    expect(anonymous.status).toBe(401)
    expect(anonymous.body).toMatchObject({ code: "UNAUTHENTICATED" })

    const forged = await t.send("me", {}, { cookie: "om_a=forged.signature" })
    expect(forged.status).toBe(401)
    expect(forged.body).toMatchObject({ code: "UNAUTHENTICATED" })
  })

  it("returns the session user, sorted permissions and channel timezone", async () => {
    const t = await twoChannels()
    const owner = await t.asOwner("me", {})
    expect(owner.status).toBe(200)
    expect(owner.body).toMatchObject({
      admin: {
        id: expect.stringMatching(/^adm_/),
        name: OWNER.name,
        email: OWNER.email,
      },
      timezone: "UTC",
      languages: ["en"],
    })
    const ownerBody = owner.body as {
      admin: { id: string }
      permissions: string[]
      globalPermissions: string[]
    }
    expect(ownerBody.admin.id).not.toMatch(/^\d+$/)
    expect(ownerBody.permissions).toEqual([...ownerBody.permissions].sort())
    expect(ownerBody.globalPermissions).toEqual([...ownerBody.globalPermissions].sort())
    // The owner's role is installation-wide, so its permissions are also global.
    expect(ownerBody.globalPermissions).toContain("settings:write")
    expect(JSON.stringify(owner.body)).not.toMatch(/"id":\s*\d+/)

    // Channel-bound admin on wholesale: permissions are per-channel, so none are global.
    const wholesale = await t.asB("me", {})
    expect(wholesale.status).toBe(200)
    const body = wholesale.body as {
      admin: { id: string; name: string; email: string }
      permissions: string[]
      globalPermissions: string[]
      timezone: string
    }
    expect(body.admin).toEqual({
      id: "adm_wholesale",
      name: "Wholesale",
      email: "wholesale@example.com",
      lang: null,
    })
    expect(body.permissions).toEqual([
      "channels:read",
      "channels:write",
      "media:read",
      "media:write",
      "products:delete",
      "products:read",
      "products:write",
      "promotions:read",
      "promotions:write",
      "settings:read",
      "settings:write",
      "stock:read",
      "stock:write",
      "themes:read",
      "themes:write",
    ])
    expect(body.globalPermissions).toEqual([])
    expect(body.timezone).toBe("UTC")
  })
  it("keeps the panel language the admin chose", async () => {
    const t = await twoChannels()
    expect((await t.asB("auth/changeLanguage", { lang: "xx" })).status).toBe(400)
    expect((await t.asB("auth/changeLanguage", { lang: "ar" })).status).toBe(200)
    expect((await t.asB("me", {})).body).toMatchObject({ admin: { lang: "ar" } })
    expect((await t.asOwner("me", {})).body).toMatchObject({ admin: { lang: null } })
  })
})
