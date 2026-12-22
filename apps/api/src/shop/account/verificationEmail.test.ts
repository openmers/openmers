import {
  createChannelRegistry,
  createDefaultChannel,
  createNotifyHandlers,
  type EmailMessage,
  loadChannels,
  runOutboxOnce,
} from "@openmers/core"
import { openTestDb } from "@openmers/test-utils"
import { afterEach, describe, expect, it } from "vitest"
import { createApp } from "../../app"
import { createNodePlatform } from "../../platform/node"
import { openNodeSqlite } from "../../platform/node/sqlite"

const NOW = 1_700_000_000_000
const HOST = "shop.test"
const SECRET = "test-auth-secret-0123456789abcdef0123"
const EMAIL = "ada@example.com"
const PASSWORD = "correct-password-1"
const PUBLIC_URL = "https://shop.example.com"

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
    publicUrl: PUBLIC_URL,
  })
  const signUp = () =>
    app.request(`http://${HOST}/rpc/shop/account/auth/signUp`, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ email: EMAIL, password: PASSWORD }),
    })
  const payload = () =>
    JSON.parse(
      sqlite.write
        .prepare(
          "SELECT payload FROM outbox WHERE event = 'customer.verification_email' ORDER BY id DESC LIMIT 1",
        )
        .pluck()
        .get() as string,
    ) as { email: string; url: string; token: string }
  return { app, platform, sqlite, signUp, payload }
}

describe("customer verification email delivery", () => {
  it("delivers the verification link to the mail provider after sign-up", async () => {
    const h = await harness()
    expect((await h.signUp()).status).toBe(200)
    const queued = h.payload()

    const sent: EmailMessage[] = []
    const handlers = createNotifyHandlers({
      email: {
        send: async (message) => {
          sent.push(message)
          return { providerId: "p-1" }
        },
      },
      from: "no-reply@shop.test",
    })
    const counters = await runOutboxOnce(h.platform, handlers, { now: NOW })

    expect(counters.sent).toBe(1)
    expect(sent).toHaveLength(1)
    expect(sent[0]).toMatchObject({ to: EMAIL, from: "no-reply@shop.test" })
    expect(sent[0]?.text).toContain(queued.url)
    expect(sent[0]?.html).toContain(queued.url)
    expect(queued.url).toBe(`https://${HOST}/account/verify?token=${queued.token}`)

    const log = h.sqlite.write
      .prepare("SELECT type, status, recipient, error FROM notification_log")
      .all()
    expect(log).toMatchObject([{ type: "verification_email", status: "sent" }])
    expect(JSON.stringify(log)).not.toContain(queued.token)
    expect(JSON.stringify(log)).not.toContain(queued.url)
  })
})
