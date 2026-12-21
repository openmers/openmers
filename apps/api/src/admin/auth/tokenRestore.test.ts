import { createChannelRegistry, createDefaultChannel, loadChannels } from "@openmers/core"
import { openTestDb } from "@openmers/test-utils"
import { afterEach, describe, expect, it } from "vitest"
import { createApp } from "../../app"
import { createNodePlatform } from "../../platform/node"
import { openNodeSqlite } from "../../platform/node/sqlite"

const NOW = 1_700_000_000_000
const HOST = "shop.test"
const SECRET = "test-auth-secret-0123456789abcdef0123"
const OWNER = { name: "Owner", email: "owner@example.com", password: "correct-password-123" }
const INVITED = { email: "invited@example.com", password: "invited-password-1" }
const NEW_PASSWORD = "brand-new-password-1"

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
  const post = (path: string, input: unknown, cookie?: string) =>
    app.request(`http://${HOST}/rpc/admin/${path}`, {
      method: "POST",
      headers: { "content-type": "application/json", ...(cookie ? { cookie } : {}) },
      body: JSON.stringify(input ?? {}),
    })
  const login = async (email: string, password: string) =>
    (await post("auth/login", { email, password })).headers
      .getSetCookie()
      .find((c) => c.startsWith("om_a="))
      ?.split(";")[0] ?? ""
  expect((await post("setup/create", OWNER)).status).toBe(200)
  const mailToken = (event: string) =>
    (
      JSON.parse(
        sqlite.write
          .prepare("SELECT payload FROM outbox WHERE event = ? ORDER BY id DESC")
          .pluck()
          .get(event) as string,
      ) as { token: string }
    ).token
  // A trigger stands in for a transient write failure of one table.
  const failWrites = (on: string) =>
    sqlite.write.exec(
      `CREATE TRIGGER fail_once BEFORE ${on} BEGIN SELECT RAISE(ABORT, 'boom'); END`,
    )
  const healWrites = () => sqlite.write.exec("DROP TRIGGER fail_once")
  return { sqlite, post, login, mailToken, failWrites, healWrites }
}

describe("admin auth token restore", () => {
  it("keeps the invite usable when the first password write fails, and single use after", async () => {
    const h = await harness()
    const owner = await h.login(OWNER.email, OWNER.password)
    expect(
      (await h.post("invites/create", { email: INVITED.email, name: "New" }, owner)).status,
    ).toBe(200)
    const token = h.mailToken("admin.invite")

    h.failWrites("INSERT ON admin_accounts")
    const failed = await h.post("auth/acceptInvite", { token, password: INVITED.password })
    expect(failed.status).toBe(500)
    h.healWrites()

    const retried = await h.post("auth/acceptInvite", { token, password: INVITED.password })
    expect(retried.status).toBe(200)
    expect(await h.login(INVITED.email, INVITED.password)).not.toBe("")
    const reused = await h.post("auth/acceptInvite", { token, password: "another-password-1" })
    expect(reused.status).toBe(400)
  })

  it("keeps the reset link usable when the password write fails, and single use after", async () => {
    const h = await harness()
    await h.post("auth/requestPasswordReset", { email: OWNER.email })
    const token = h.mailToken("admin.password_reset")

    h.failWrites("UPDATE ON admin_accounts")
    const failed = await h.post("auth/resetPassword", { token, password: NEW_PASSWORD })
    expect(failed.status).toBe(500)
    h.healWrites()
    expect(await h.login(OWNER.email, OWNER.password)).not.toBe("")

    const retried = await h.post("auth/resetPassword", { token, password: NEW_PASSWORD })
    expect(retried.status).toBe(200)
    expect(await h.login(OWNER.email, NEW_PASSWORD)).not.toBe("")
    const reused = await h.post("auth/resetPassword", { token, password: "another-password-1" })
    expect(reused.status).toBe(400)
  })

  it("restores the reset link when the session bump fails, and the retry ends old sessions", async () => {
    const h = await harness()
    const stale = await h.login(OWNER.email, OWNER.password)
    await h.post("auth/requestPasswordReset", { email: OWNER.email })
    const token = h.mailToken("admin.password_reset")

    h.failWrites("UPDATE OF session_version ON admin_users")
    const failed = await h.post("auth/resetPassword", { token, password: NEW_PASSWORD })
    expect(failed.status).toBe(500)
    h.healWrites()

    const retried = await h.post("auth/resetPassword", { token, password: NEW_PASSWORD })
    expect(retried.status).toBe(200)
    const staleUse = await h.post(
      "auth/changePassword",
      { currentPassword: NEW_PASSWORD, newPassword: "another-password-1" },
      stale,
    )
    expect(staleUse.status).toBe(401)
    expect(
      h.sqlite.write
        .prepare("SELECT count(*) FROM audit_log WHERE action = 'admins:reset_password'")
        .pluck()
        .get(),
    ).toBe(1)
  })
})
