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
const FIRST = "stranger-password-1"
const SECOND = "owner-password-2"

const closers: (() => void)[] = []
afterEach(() => {
  for (const close of closers.splice(0)) close()
})

async function harness() {
  const clock = { now: NOW }
  const file = openTestDb({ file: true })
  const sqlite = openNodeSqlite(file.path)
  const platform = createNodePlatform({ sqlite, now: () => clock.now, kek: "test-kek" })
  closers.push(() => {
    platform.close()
    file.close()
  })
  await createDefaultChannel(platform, { publicId: "chn_main", code: "main", domain: HOST }, NOW)
  const channels = createChannelRegistry({
    load: () => loadChannels(platform),
    version: async () => 1,
  })
  const app = createApp({ platform, channels, now: () => clock.now, authSecret: SECRET })
  const call = async (path: string, input: unknown) => {
    const res = await app.request(`http://${HOST}/rpc/shop/account/auth/${path}`, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify(input),
    })
    return { status: res.status, json: await res.json() }
  }
  const mails = () =>
    sqlite.write
      .prepare("SELECT payload FROM outbox WHERE event = 'customer.verification_email'")
      .pluck()
      .all()
      .map((p) => JSON.parse(p as string) as { email: string; token: string })
  return { clock, call, mails }
}

describe("shop account auth/signUp for an existing address", () => {
  it("a repeated sign-up of an unverified address takes over its password and mails a new link", async () => {
    const h = await harness()
    await h.call("signUp", { email: EMAIL, password: FIRST })
    h.clock.now += 60_000
    expect(await h.call("signUp", { email: EMAIL, password: SECOND })).toEqual({
      status: 200,
      json: { ok: true },
    })
    const mails = h.mails()
    expect(mails).toHaveLength(2)

    // Even the first link (mailed for the stranger's sign-up) now binds the latest password only.
    expect((await h.call("verifyEmail", { token: mails[0]?.token })).status).toBe(200)
    expect((await h.call("signIn", { email: EMAIL, password: FIRST })).status).toBe(401)
    expect((await h.call("signIn", { email: EMAIL, password: SECOND })).status).toBe(200)
  })

  it("within the mail budget only: a sign-up inside the minute changes nothing", async () => {
    const h = await harness()
    await h.call("signUp", { email: EMAIL, password: FIRST })
    expect((await h.call("signUp", { email: EMAIL, password: SECOND })).status).toBe(200)
    const mails = h.mails()
    expect(mails).toHaveLength(1)
    expect((await h.call("verifyEmail", { token: mails[0]?.token })).status).toBe(200)
    expect((await h.call("signIn", { email: EMAIL, password: FIRST })).status).toBe(200)
  })

  it("a verified account keeps its password and gets no mail", async () => {
    const h = await harness()
    await h.call("signUp", { email: EMAIL, password: FIRST })
    expect((await h.call("verifyEmail", { token: h.mails()[0]?.token })).status).toBe(200)
    h.clock.now += 60_000
    expect(await h.call("signUp", { email: EMAIL, password: SECOND })).toEqual({
      status: 200,
      json: { ok: true },
    })
    expect(h.mails()).toHaveLength(1)
    expect((await h.call("signIn", { email: EMAIL, password: SECOND })).status).toBe(401)
    expect((await h.call("signIn", { email: EMAIL, password: FIRST })).status).toBe(200)
  })
})
