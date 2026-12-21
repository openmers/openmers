import { createChannelRegistry, createDefaultChannel, loadChannels } from "@openmers/core"
import { openTestDb } from "@openmers/test-utils"
import { afterEach, expect, it } from "vitest"
import { createApp } from "../../app"
import { createNodePlatform } from "../../platform/node"
import { openNodeSqlite } from "../../platform/node/sqlite"

const NOW = 1_700_000_000_000
const HOST = "shop.test"
const SECRET = "test-auth-secret-0123456789abcdef0123"
const OWNER = { name: "Owner", email: "owner@example.com", password: "correct-password-123" }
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
  const login = async (password = OWNER.password) =>
    cookieOf(await post("auth/login", { email: OWNER.email, password }))
  expect((await post("setup/create", OWNER)).status).toBe(200)
  const one = (query: string) => sqlite.write.prepare(query).pluck().get()
  const resetMails = () =>
    (
      sqlite.write
        .prepare("SELECT payload FROM outbox WHERE event = 'admin.password_reset' ORDER BY id")
        .pluck()
        .all() as string[]
    ).map((payload) => JSON.parse(payload) as { token: string; url?: string })
  return { sqlite, post, login, one, resetMails }
}

const cookieOf = (res: Response) =>
  res.headers
    .getSetCookie()
    .find((c) => c.startsWith("om_a="))
    ?.split(";")[0] ?? ""

it("retires an open reset link, and the new password still resets through a fresh link", async () => {
  const h = await harness()
  const cookie = await h.login()
  await h.post("auth/requestPasswordReset", { email: OWNER.email })
  const [old] = h.resetMails()
  if (!old) throw new Error("expected a reset mail")

  const changed = await h.post(
    "auth/changePassword",
    { currentPassword: OWNER.password, newPassword: NEW_PASSWORD },
    { cookie },
  )
  expect(changed.status).toBe(200)

  const stale = await h.post("auth/resetPassword", { token: old.token, password: "x-another-1" })
  expect(stale.status).toBe(400)

  await h.post("auth/requestPasswordReset", { email: OWNER.email })
  const fresh = h.resetMails().at(-1)
  if (!fresh) throw new Error("expected a fresh reset mail")
  const ok = await h.post("auth/resetPassword", {
    token: fresh.token,
    password: "x-another-1",
  })
  expect(ok.status).toBe(200)
  expect(await h.login("x-another-1")).not.toBe("")
})
