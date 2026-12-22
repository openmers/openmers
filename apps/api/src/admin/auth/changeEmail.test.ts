import { createChannelRegistry, createDefaultChannel, loadChannels } from "@openmers/core"
import { createAdminUser, openTestDb } from "@openmers/test-utils"
import { afterEach, describe, expect, it } from "vitest"
import { createApp } from "../../app"
import { createNodePlatform } from "../../platform/node"
import { openNodeSqlite } from "../../platform/node/sqlite"

const NOW = 1_700_000_000_000
const HOST = "shop.test"
const SECRET = "test-auth-secret-0123456789abcdef0123"
const OWNER = { name: "Owner", email: "owner@example.com", password: "correct-password-123" }
const NEW_EMAIL = "New.Owner@Example.com"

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
  const app = createApp({
    platform,
    channels,
    now: () => NOW,
    authSecret: SECRET,
    publicUrl: "https://shop.test",
  })
  const post = (path: string, input: unknown, headers: Record<string, string> = {}) =>
    app.request(`http://${HOST}/rpc/admin/${path}`, {
      method: "POST",
      headers: { "content-type": "application/json", ...headers },
      body: JSON.stringify(input ?? {}),
    })
  const login = async (email = OWNER.email) =>
    cookieOf(await post("auth/login", { email, password: OWNER.password }))
  expect((await post("setup/create", OWNER)).status).toBe(200)
  const one = (query: string) => sqlite.write.prepare(query).pluck().get()
  return { sqlite, post, login, one }
}

const cookieOf = (res: Response) =>
  res.headers
    .getSetCookie()
    .find((c) => c.startsWith("om_a="))
    ?.split(";")[0] ?? ""

describe("admin.auth.changeEmail", () => {
  it("moves the sign-in, keeps the session and tells the old address", async () => {
    const h = await harness()
    const cookie = await h.login()
    await h.post("auth/requestPasswordReset", { email: OWNER.email })
    const res = await h.post(
      "auth/changeEmail",
      { currentPassword: OWNER.password, email: NEW_EMAIL },
      { cookie },
    )
    expect(res.status).toBe(200)

    const me = (await (await h.post("me", {}, { cookie })).json()) as { admin: { email: string } }
    expect(me.admin.email).toBe("new.owner@example.com")
    expect(await h.login()).toBe("")
    expect(await h.login(NEW_EMAIL)).not.toBe("")
    expect(h.one("SELECT count(*) FROM admin_invites WHERE accepted_at IS NULL")).toBe(0)
    const mail = JSON.parse(
      String(h.one("SELECT payload FROM outbox WHERE event = 'notify.send'")),
    ) as Record<string, unknown>
    expect(mail).toMatchObject({
      type: "admin_email_changed",
      recipient: OWNER.email,
      data: { name: OWNER.name, newEmail: "new.owner@example.com" },
    })
    expect(h.one("SELECT count(*) FROM audit_log WHERE action = 'admins:change_email'")).toBe(1)
  })

  it("refuses a wrong password and an address in use, changing nothing", async () => {
    const h = await harness()
    const cookie = await h.login()
    await createAdminUser(h.sqlite.write, {
      publicId: "adm_second00001",
      name: "S",
      email: "second@example.com",
      password: "second-password-1",
      now: NOW,
    })
    const wrong = await h.post(
      "auth/changeEmail",
      { currentPassword: "wrong-password-1", email: NEW_EMAIL },
      { cookie },
    )
    expect(wrong.status).toBe(400)
    const taken = await h.post(
      "auth/changeEmail",
      { currentPassword: OWNER.password, email: "Second@example.com" },
      { cookie },
    )
    expect(taken.status).toBe(409)
    expect(await h.login()).not.toBe("")
    expect(h.one("SELECT count(*) FROM outbox WHERE event = 'notify.send'")).toBe(0)
  })

  it("needs a signed-in admin", async () => {
    const h = await harness()
    const res = await h.post("auth/changeEmail", {
      currentPassword: OWNER.password,
      email: NEW_EMAIL,
    })
    expect(res.status).toBe(401)
  })
})
