import { createHmac } from "node:crypto"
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
  const login = (cookie = "") =>
    post("auth/login", { email: OWNER.email, password: OWNER.password }, { cookie })
  expect((await post("setup/create", OWNER)).status).toBe(200)
  const one = (query: string) => sqlite.write.prepare(query).pluck().get()
  return { sqlite, post, login, one }
}

/** Every cookie of the response that still has a value, as a request header. */
const cookies = (res: Response) =>
  res.headers
    .getSetCookie()
    .map((c) => c.split(";")[0] ?? "")
    .filter((c) => !c.endsWith("="))
    .join("; ")

/** RFC 6238 code of the secret in an `otpauth://` address. */
function codeOf(uri: string): string {
  const bits = [...(new URL(uri).searchParams.get("secret") ?? "")]
    .map((c) => "ABCDEFGHIJKLMNOPQRSTUVWXYZ234567".indexOf(c).toString(2).padStart(5, "0"))
    .join("")
  const key = Buffer.from((bits.match(/.{8}/g) ?? []).map((byte) => Number.parseInt(byte, 2)))
  const counter = Buffer.alloc(8)
  counter.writeBigUInt64BE(BigInt(Math.floor(Date.now() / 30_000)))
  const mac = createHmac("sha1", key).update(counter).digest()
  const value = mac.readUInt32BE((mac.at(-1) ?? 0) & 15) & 0x7fffffff
  return String(value % 1_000_000).padStart(6, "0")
}
const currentPassword = OWNER.password

async function withTwoFactor() {
  const h = await harness()
  const session = cookies(await h.login())
  const started = await h.post("auth/twoFactorStart", { currentPassword }, { cookie: session })
  expect(started.status).toBe(200)
  const setup = (await started.json()) as { uri: string; recoveryCodes: string[] }
  // not in force before the app proved itself
  expect(await (await h.login()).json()).toEqual({ ok: true })
  const code = codeOf(setup.uri)
  const wrong = await h.post("auth/twoFactorConfirm", { code: "abcdef" }, { cookie: session })
  expect(wrong.status).toBe(400)
  const confirmed = await h.post("auth/twoFactorConfirm", { code }, { cookie: session })
  expect(confirmed.status).toBe(200)
  return { ...h, ...setup, cookie: cookies(confirmed) }
}

describe("admin two-step sign-in", () => {
  it("asks for a code after the password; no session exists before it", async () => {
    const h = await withTwoFactor()
    expect((await h.post("me", {}, { cookie: h.cookie })).status).toBe(200)
    const first = await h.login()
    expect(await first.json()).toEqual({ ok: true, twoFactor: true })
    const pending = cookies(first)
    expect((await h.post("me", {}, { cookie: pending })).status).toBe(401)
    expect((await h.post("auth/twoFactorVerify", { code: "123456x" })).status).toBe(401)
    const wrong = await h.post("auth/twoFactorVerify", { code: "wrong-code" }, { cookie: pending })
    expect(wrong.status).toBe(400)
    const second = await h.post(
      "auth/twoFactorVerify",
      { code: codeOf(h.uri), trustDevice: true },
      { cookie: pending },
    )
    expect(second.status).toBe(200)
    expect((await h.post("me", {}, { cookie: cookies(second) })).status).toBe(200)
    // a trusted browser is not asked again
    expect(await (await h.login(cookies(second))).json()).toEqual({ ok: true })
    // nothing readable is stored
    const secret = new URL(h.uri).searchParams.get("secret") ?? "-"
    expect(String(h.one("SELECT secret || backup_codes FROM admin_two_factors"))).not.toContain(
      secret,
    )
  })

  it("takes a recovery code once and stops an attempt after five wrong codes", async () => {
    const h = await withTwoFactor()
    const [code] = h.recoveryCodes
    const use = async () =>
      h.post("auth/twoFactorVerify", { code }, { cookie: cookies(await h.login()) })
    expect((await use()).status).toBe(200)
    expect((await use()).status).toBe(400)
    const cookie = cookies(await h.login())
    const statuses: number[] = []
    for (let i = 0; i < 6; i++) {
      statuses.push(
        (await h.post("auth/twoFactorVerify", { code: "nope-nope" }, { cookie })).status,
      )
    }
    expect(statuses).toEqual([400, 400, 400, 400, 400, 401])
  })

  it("needs the password to turn off or get new codes, and records it", async () => {
    const h = await withTwoFactor()
    const bad = { currentPassword: "wrong-password-1" }
    const cookie = h.cookie
    expect((await h.post("auth/twoFactorStop", bad, { cookie })).status).toBe(400)
    expect((await h.post("auth/twoFactorCodes", bad, { cookie })).status).toBe(400)
    expect((await h.post("auth/twoFactorStart", { currentPassword }, { cookie })).status).toBe(409)
    const fresh = await h.post("auth/twoFactorCodes", { currentPassword }, { cookie })
    expect(((await fresh.json()) as { recoveryCodes: string[] }).recoveryCodes).toHaveLength(10)
    const stopped = await h.post("auth/twoFactorStop", { currentPassword }, { cookie })
    expect(stopped.status).toBe(200)
    const status = await h.post("auth/twoFactorStatus", {}, { cookie: cookies(stopped) })
    expect(await status.json()).toEqual({ enabled: false })
    expect(await (await h.login()).json()).toEqual({ ok: true })
    expect(
      h.one("SELECT group_concat(action) FROM audit_log WHERE action LIKE '%two_factor%'"),
    ).toBe("admins:two_factor_codes,admins:two_factor_off,admins:two_factor_on")
  })
})
