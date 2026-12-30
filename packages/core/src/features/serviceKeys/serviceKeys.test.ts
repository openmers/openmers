import { describeOnTargets } from "@openmers/test-utils"
import { expect, it, vi } from "vitest"
import { sqlitePlatform } from "../__testing__/sqlitePlatform"
import { hostAllowed } from "./hosts"
import { listServiceKeys, removeServiceKey, saveServiceKey } from "./keys"
import { pageText } from "./pageText"
import { type OutsideRequest, requestOutside } from "./request"

const VALUE = "rl_live_abc/12345+Xy"
const PUBLIC = "93.184.216.34"

describeOnTargets("keys of outside services", (getDb) => {
  const setup = (answer: Partial<{ status: number; text: string; location: string }> = {}) => {
    const fetch = vi.fn(async (_url: string, _init: RequestInit) => ({
      status: answer.status ?? 200,
      headers: new Headers(answer.location ? { location: answer.location } : {}),
      text: answer.text ?? "ok",
      cut: false,
    }))
    const resolve = vi.fn(async () => [PUBLIC])
    const platform = {
      ...sqlitePlatform(getDb()),
      secrets: { kek: "test-kek" },
      outside: { fetch, resolve },
    }
    const ctx = { platform, now: 1, actor: { type: "system" as const } }
    const save = (hosts = ["api.reloop.sh"], name = "RELOOP_KEY", value = VALUE) =>
      saveServiceKey(ctx, { name, hosts, value })
    const ask = (request: Partial<OutsideRequest>) =>
      requestOutside(platform, { method: "GET", url: "https://api.reloop.sh/v1", ...request })
    return { ctx, platform, fetch, resolve, save, ask }
  }

  it("puts the key in the address, a header and the body, and takes it out of the answer", async () => {
    const t = setup({ text: `echo ${VALUE} ${btoa(VALUE)} ${encodeURIComponent(VALUE)} end` })
    await t.save()
    const answer = await t.ask({
      method: "POST",
      url: "https://api.reloop.sh/v1?k={{RELOOP_KEY}}",
      headers: { Authorization: "Basic {{base64:RELOOP_KEY}}" },
      body: { key: "{{ RELOOP_KEY }}" },
    })
    const [url, init] = t.fetch.mock.calls[0] ?? []
    expect(url).toBe(`https://api.reloop.sh/v1?k=${encodeURIComponent(VALUE)}`)
    expect(init?.headers).toMatchObject({ authorization: `Basic ${btoa(VALUE)}` })
    expect(init?.body).toBe(JSON.stringify({ key: VALUE }))
    expect(init?.redirect).toBe("manual")
    expect(answer.text).toBe("echo [key] [key] [key] end")
  })

  it("joins two keys to a user name and password, and takes them out of the answer", async () => {
    const pair = btoa(`shop:${VALUE}`)
    const t = setup({ text: `echo ${pair}` })
    await t.save()
    await t.save(["api.reloop.sh"], "USER", "shop")
    const answer = await t.ask({ headers: { a: "Basic {{base64:USER:RELOOP_KEY}}" } })
    expect(t.fetch.mock.calls[0]?.[1].headers).toMatchObject({ a: `Basic ${pair}` })
    expect(answer.text).toBe("echo [key]")
    await t.save(["other.test"], "USER", "shop")
    const elsewhere = t.ask({ headers: { a: "Basic {{base64:USER:RELOOP_KEY}}" } })
    await expect(elsewhere).rejects.toThrow(/USER may only be sent to other\.test/)
  })

  it.each([
    ["another host", "https://evil.test/{{RELOOP_KEY}}", /may only be sent to api\.reloop\.sh/],
    ["a host with the key in it", "https://{{RELOOP_KEY}}.evil.test/", /not a valid address/],
    ["a key nobody saved", "https://api.reloop.sh/{{OTHER}}", /no saved key OTHER/],
    ["plain http", "http://api.reloop.sh/", /https/],
    ["an address inside the network", "https://127.0.0.1/", /IP literal/],
  ])("sends nothing to %s", async (_name, url, message) => {
    const t = setup()
    await t.save()
    await expect(t.ask({ url })).rejects.toThrow(message)
    expect(t.fetch).not.toHaveBeenCalled()
  })

  it("refuses a name that leads inside the network and never repeats an error text", async () => {
    const t = setup()
    await t.save()
    t.resolve.mockResolvedValueOnce(["10.0.0.5"])
    await expect(t.ask({})).rejects.toThrow(/private network/)
    t.fetch.mockRejectedValueOnce(new Error(`bad header ${VALUE}`))
    const failed = await t.ask({ headers: { a: "{{RELOOP_KEY}}" } }).catch(String)
    expect(failed).toContain("could not be reached")
    expect(failed).not.toContain(VALUE)
  })

  it("binds the value to its hosts, keeps names apart and audits no value", async () => {
    const t = setup()
    await t.save(["api.reloop.sh"], "A_B")
    await t.save(["api.reloop.sh"], "AXB")
    await t.save(["other.test"], "A_B")
    expect(getDb().prepare("SELECT count(*) FROM secrets").pluck().get()).toBe(2)
    expect((await t.ask({ headers: { a: "{{AXB}}" } })).status).toBe(200)
    // someone with write access to the table alone cannot point a key elsewhere
    getDb().prepare(`UPDATE service_keys SET hosts = '["api.reloop.sh"]' WHERE name = 'A_B'`).run()
    await expect(t.ask({ headers: { a: "{{A_B}}" } })).rejects.toThrow()
    const stored = JSON.stringify(getDb().prepare("SELECT * FROM audit_log").all())
    expect(stored).not.toContain(VALUE)

    await removeServiceKey(t.ctx, "AXB")
    expect((await listServiceKeys(t.platform)).map(({ name }) => name)).toEqual(["A_B"])
    await expect(removeServiceKey(t.ctx, "AXB")).rejects.toMatchObject({ code: "NOT_FOUND" })
  })

  it.each([["*.com"], ["reloop"], ["https://x.test"], ["1.2.3.4"], ["a b.test"]])(
    "does not take %s as a host",
    async (host) => {
      await expect(setup().save([host])).rejects.toMatchObject({ code: "INVALID_INPUT" })
    },
  )
})

it("lets *. stand for subdomains only", () => {
  expect(hostAllowed("api.reloop.sh", ["*.reloop.sh"])).toBe(true)
  expect(hostAllowed("reloop.sh", ["*.reloop.sh"])).toBe(false)
  expect(hostAllowed("evilreloop.sh", ["*.reloop.sh"])).toBe(false)
})

it("reads a page as text with its links", () => {
  const html = `<head><title>x</title></head><style>a{}</style><h1>Send &amp; go</h1>
    <p>See <a class="b" href="/docs">the docs</a>.</p><script>evil()</script>`
  expect(pageText(html)).toBe("Send & go\n\nSee the docs (/docs) .")
})
