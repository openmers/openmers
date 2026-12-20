import { createChannelRegistry, createDefaultChannel, loadChannels } from "@openmers/core"
import { openTestDb } from "@openmers/test-utils"
import { afterEach, describe, expect, it } from "vitest"
import { createApp } from "../../app"
import { createNodePlatform } from "../../platform/node"
import { openNodeSqlite } from "../../platform/node/sqlite"

const NOW = 1_700_000_000_000
const HOST = "shop.test"
const SECRET = "test-auth-secret-0123456789abcdef0123"
const EMAIL = "ada@example.com"
const OLD = "old-password-1"
const NEW = "new-password-1"

const closers: (() => void)[] = []
afterEach(() => {
  for (const close of closers.splice(0)) close()
})

async function harness() {
  const file = openTestDb({ file: true })
  const sqlite = openNodeSqlite(file.path)
  const platform = createNodePlatform({ sqlite, now: () => NOW, kek: "test-kek" })
  closers.push(() => {
    platform.close()
    file.close()
  })
  await createDefaultChannel(platform, { publicId: "chn_main", code: "main", domain: HOST }, NOW)
  const channels = createChannelRegistry({
    load: () => loadChannels(platform),
    version: async () => 1,
  })
  const app = createApp({ platform, channels, now: () => NOW, authSecret: SECRET })
  const call = async (path: string, input?: unknown, cookie?: string) => {
    const res = await app.request(`http://${HOST}/rpc/shop/account/${path}`, {
      method: "POST",
      headers: { "content-type": "application/json", ...(cookie ? { cookie } : {}) },
      body: JSON.stringify(input ?? {}),
    })
    // biome-ignore lint/suspicious/noExplicitAny: test reads nested response fields loosely
    return { res, status: res.status, json: (await res.json()) as Record<string, any> }
  }
  const one = <T>(sql: string) => sqlite.write.prepare(sql).pluck().get() as T
  const cookieOf = (res: Response) =>
    res.headers
      .getSetCookie()
      .find((c) => c.startsWith("om_s="))
      ?.split(";")[0] ?? ""
  const signIn = async (password = OLD) => {
    const r = await call("auth/signIn", { email: EMAIL, password })
    return { status: r.status, cookie: cookieOf(r.res) }
  }

  expect((await call("auth/signUp", { email: EMAIL, password: OLD })).status).toBe(200)
  const { token } = JSON.parse(
    one<string>("SELECT payload FROM outbox WHERE event = 'customer.verification_email'"),
  ) as { token: string }
  expect((await call("auth/verifyEmail", { token })).status).toBe(200)
  return { call, one, signIn, cookieOf }
}

describe("shop.account password change and profile", () => {
  it("requires a session", async () => {
    const h = await harness()
    const r = await h.call("auth/changePassword", { currentPassword: OLD, newPassword: NEW })
    expect(r.status).toBe(401)
    expect((await h.call("updateProfile", { version: 0, firstName: "Ada" })).status).toBe(401)
  })

  it("rejects a wrong current password and keeps the old one", async () => {
    const h = await harness()
    const { cookie } = await h.signIn()
    const r = await h.call(
      "auth/changePassword",
      { currentPassword: "wrong-password-1", newPassword: NEW },
      cookie,
    )
    expect(r.status).toBe(400)
    expect((await h.signIn()).status).toBe(200)
    expect(h.one<number>("SELECT count(*) FROM audit_log")).toBe(0)
  })

  it("changes the password, ends other sessions, keeps the caller signed in and audits", async () => {
    const h = await harness()
    const { cookie: other } = await h.signIn()
    const { cookie } = await h.signIn()

    const r = await h.call(
      "auth/changePassword",
      { currentPassword: OLD, newPassword: NEW },
      cookie,
    )
    expect(r.status).toBe(200)
    const fresh = h.cookieOf(r.res)
    expect(fresh).not.toBe("")

    expect((await h.call("me", {}, other)).status).toBe(401)
    expect((await h.call("me", {}, cookie)).status).toBe(401)
    expect((await h.call("me", {}, fresh)).status).toBe(200)
    expect((await h.signIn(OLD)).status).toBe(401)
    expect((await h.signIn(NEW)).status).toBe(200)

    expect(h.one<string>("SELECT action FROM audit_log")).toBe("customers:change_password")
    expect(h.one<string>("SELECT before IS NULL AND after IS NULL FROM audit_log")).toBe(1)
  })

  it("updates the name under the version guard", async () => {
    const h = await harness()
    const { cookie } = await h.signIn()
    const me = await h.call("me", {}, cookie)
    const version = me.json.customer.version as number

    const r = await h.call(
      "updateProfile",
      { version, firstName: " Ada ", lastName: "Lovelace" },
      cookie,
    )
    expect(r.json).toEqual({ version: version + 1 })
    const after = await h.call("me", {}, cookie)
    expect(after.json.customer).toMatchObject({ firstName: "Ada", lastName: "Lovelace" })

    const stale = await h.call("updateProfile", { version, firstName: "X" }, cookie)
    expect(stale.status).toBe(409)
    const cleared = await h.call("updateProfile", { version: version + 1, lastName: "" }, cookie)
    expect(cleared.status).toBe(200)
    expect((await h.call("me", {}, cookie)).json.customer).toMatchObject({
      firstName: "Ada",
      lastName: null,
    })
  })
})
