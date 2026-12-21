import { createAdminUser } from "@openmers/test-utils"
import { afterEach, describe, expect, it } from "vitest"
import { WHOLESALE } from "../__testing__/twoChannels"
import { bearer, closeHarnesses, harness, NOW } from "./apiKeys.testUtils"

afterEach(closeHarnesses)

describe("machine key lifecycle", () => {
  it("records last use (throttled) and refuses the key once it expires", async () => {
    let now = NOW
    const h = await harness(() => now)
    const cookie = await h.loginOwner()
    const res = await h.client(cookie).create.$post({
      json: { name: "Temp", permissions: ["settings:read"], expiresAt: NOW + 60 * 60_000 },
    })
    expect(res.status).toBe(200)
    const { key } = (await res.json()) as { key: string }
    const lastUsed = () => h.sqlite.write.prepare("SELECT last_used_at FROM api_keys").pluck().get()

    expect((await h.post("redirects/list", {}, bearer(key))).status).toBe(200)
    expect(lastUsed()).toBe(NOW)
    now = NOW + 60_000
    expect((await h.post("redirects/list", {}, bearer(key))).status).toBe(200)
    expect(lastUsed()).toBe(NOW)

    now = NOW + 60 * 60_000
    expect((await h.post("redirects/list", {}, bearer(key))).status).toBe(401)
    const [item] = (await (await h.client(cookie).list.$post()).json()) as { expiresAt: number }[]
    expect(item?.expiresAt).toBe(NOW + 60 * 60_000)
  })

  it("limits a channel admin to the keys of their channels; revoking needs only apiKeys:write", async () => {
    const h = await harness()
    const owner = await h.loginOwner()
    const wholesaleId = h.sqlite.write
      .prepare("SELECT id FROM channels WHERE public_id = ?")
      .pluck()
      .get(WHOLESALE.publicId) as number
    await createAdminUser(h.sqlite.write, {
      email: "k@example.com",
      password: "keys-password-123",
      role: {
        code: "keys",
        permissions: ["apiKeys:read", "apiKeys:write"],
        channelId: wholesaleId,
      },
      now: NOW,
    })
    const main = await h.issue(owner, ["settings:read"], ["chn_main"])
    const everywhere = await h.issue(owner, ["settings:read"])
    const both = await h.issue(owner, ["settings:read"], ["chn_main", WHOLESALE.publicId])
    const own = await h.issue(owner, ["settings:read"], [WHOLESALE.publicId])
    const cookie = await h.login("k@example.com", "keys-password-123")
    const headers = { cookie, "x-openmers-channel": WHOLESALE.code }

    const list = await h.post("apiKeys/list", {}, headers)
    expect(((await list.json()) as { publicId: string }[]).map((k) => k.publicId)).toEqual([
      own.publicId,
    ])
    const revoke = async (publicId: string) =>
      (await h.post("apiKeys/revoke", { publicId }, headers)).status
    for (const key of [main, everywhere, both]) expect(await revoke(key.publicId)).toBe(403)
    expect(await revoke(own.publicId)).toBe(200)
  })

  it("refuses an expiry in the past on create", async () => {
    const h = await harness()
    const cookie = await h.loginOwner()
    const res = await h.client(cookie).create.$post({
      json: { name: "Old", permissions: ["settings:read"], expiresAt: NOW - 1 },
    })
    expect(res.status).toBe(400)
  })

  it("shrinks to the issuer's current grants when the issuer is demoted", async () => {
    const h = await harness()
    await h.loginOwner()
    await createAdminUser(h.sqlite.write, {
      email: "k@example.com",
      password: "keys-password-123",
      role: { code: "keys", permissions: ["apiKeys:write", "settings:read", "settings:write"] },
      now: NOW,
    })
    const { key } = await h.issue(await h.login("k@example.com", "keys-password-123"), [
      "settings:read",
      "settings:write",
    ])
    const create = () => h.post("redirects/create", { fromPath: "/a", toPath: "/b" }, bearer(key))
    expect((await create()).status).toBe(200)

    h.sqlite.write.prepare("DELETE FROM role_permissions WHERE permission = 'settings:write'").run()
    expect((await create()).status).toBe(403)
    expect((await h.post("redirects/list", {}, bearer(key))).status).toBe(200)
  })
})
