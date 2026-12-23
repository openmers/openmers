import { settings } from "@openmers/db"
import { describeOnTargets } from "@openmers/test-utils"
import { expect, it, vi } from "vitest"
import { sqlitePlatform } from "../../__testing__/sqlitePlatform"
import { saveServiceKey } from "../../serviceKeys"
import {
  currentSender,
  loadMailService,
  mailServiceSummary,
  serviceEmailProvider,
  stopMailService,
  tryMailService,
  useMailService,
} from "."

const KEY = "re_secret_value_1234"
const service = {
  name: "Relay",
  from: "shop@example.test",
  url: "https://api.relay.test/emails",
  headers: { Authorization: "Bearer {{RELAY_KEY}}", "Idempotency-Key": "{{id}}" },
  body: {
    from: "{{from}}",
    to: ["{{to}}"],
    reply_to: "{{replyTo}}",
    subject: "{{subject}}",
    html: "{{html}}",
    headers: "{{headers}}",
  },
}
const message = {
  to: "ada@example.test",
  from: '"Shop" <shop@example.test>',
  subject: 'Hello "Ada"',
  html: "<p>Hi</p>",
  text: "Hi",
  idempotencyKey: "job_1",
}

describeOnTargets("outside mail service", (getDb) => {
  const setup = async (status = 200, text = '{"id":"m_1"}') => {
    const fetch = vi.fn(async (_url: string, _init: RequestInit) => ({
      status,
      headers: new Headers(),
      text,
      cut: false,
    }))
    const platform = {
      ...sqlitePlatform(getDb()),
      secrets: { kek: "test-kek" },
      outside: { fetch, resolve: async () => ["93.184.216.34"] },
    }
    const ctx = { platform, now: 1, actor: { type: "system" as const } }
    await saveServiceKey(ctx, { name: "RELAY_KEY", hosts: ["api.relay.test"], value: KEY })
    const sent = () => JSON.parse(String(fetch.mock.calls.at(-1)?.[1].body))
    return { ctx, platform, fetch, sent }
  }

  it("fills the message in, and leaves a key spelled in it as text", async () => {
    const t = await setup()
    const provider = serviceEmailProvider(t.platform, service)
    const html = "<p>{{RELAY_KEY}} {{to}}</p>"
    const headers = { "List-Unsubscribe": "<https://shop.test/u?t={{RELAY_KEY}}>" }
    expect(await provider.send({ ...message, html, headers })).toEqual({ providerId: "m_1" })
    expect(t.sent()).toEqual({
      from: message.from,
      to: [message.to],
      reply_to: "shop@example.test",
      subject: message.subject,
      html,
      headers,
    })
    expect(t.fetch.mock.calls[0]?.[1].headers).toMatchObject({
      authorization: `Bearer ${KEY}`,
      "idempotency-key": "job_1",
    })
    await provider.send(message)
    expect(t.sent()).not.toHaveProperty("headers")
  })

  it("encodes a form, and fails with the answer of the service", async () => {
    const t = await setup(422, `domain not verified ${KEY}`)
    const form = {
      ...service,
      headers: { "Content-Type": "application/x-www-form-urlencoded" },
      body: "to={{to}}&subject={{subject}}&html={{html}}",
    }
    await expect(serviceEmailProvider(t.platform, form).send(message)).rejects.toThrow(/422/)
    expect(t.fetch.mock.calls[0]?.[1].body).toBe(
      "to=ada%40example.test&subject=Hello%20%22Ada%22&html=%3Cp%3EHi%3C%2Fp%3E",
    )
    const failed = await serviceEmailProvider(t.platform, service).send(message).catch(String)
    expect(failed).toContain("domain not verified [key]")
  })

  it("is used only after a test went out, and only as it was tried", async () => {
    const server = { email: { send: vi.fn() }, from: "server@example.test" }
    const refused = await setup(401, "no")
    const input = { channelId: 1, recipient: "owner@example.test", service }
    const summary = mailServiceSummary(service)
    expect(await tryMailService(refused.ctx, input)).toMatchObject({ status: "failed" })
    await expect(useMailService(refused.ctx, summary)).rejects.toThrow(/test e-mail/)

    const { ctx, platform, sent } = await setup()
    expect(await tryMailService(ctx, input)).toEqual({ status: "sent" })
    expect(sent().to).toEqual(["owner@example.test"])
    expect((await currentSender(platform, server))?.from).toBe("server@example.test")
    await expect(useMailService(ctx, { ...summary, host: "other.test" })).rejects.toThrow()
    await useMailService(ctx, summary)
    expect((await currentSender(platform, server))?.from).toBe("shop@example.test")
    const rows = await platform.db.select({ value: settings.value }).from(settings)
    expect(JSON.stringify(rows)).not.toContain(KEY)

    await stopMailService(ctx)
    expect((await currentSender(platform, server))?.from).toBe("server@example.test")
    expect(await currentSender(platform)).toBeUndefined()
    expect(await loadMailService(platform.db)).toEqual({ active: null, tried: null })
  })

  it("refuses a request without the message in it", async () => {
    const { ctx } = await setup()
    const input = { channelId: 1, recipient: "o@example.test" }
    const { subject: _subject, ...body } = service.body
    await expect(tryMailService(ctx, { ...input, service: { ...service, body } })).rejects.toThrow(
      /\{\{subject\}\}/,
    )
    await expect(
      tryMailService(ctx, { ...input, service: { ...service, url: "http://api.relay.test" } }),
    ).rejects.toThrow(/url/)
    await expect(
      tryMailService(ctx, { ...input, service: { ...service, headers: {} } }),
    ).rejects.toThrow(/no saved key/)
  })
})
