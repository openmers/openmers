import { expect, it } from "vitest"
import { edgeReads } from "./edgeReads"

const PUBLIC = { "cache-control": "public, max-age=60, s-maxage=300", "cache-tag": "catalog" }

function setup(headers: Record<string, string> = PUBLIC, status = 200) {
  const entries = new Map<string, Response>()
  const calls: Request[] = []
  const read = edgeReads({
    cache: {
      match: async (request) => entries.get(request.url)?.clone(),
      put: async (request, response) => void entries.set(request.url, response),
    },
    fetchApi: async (request) => {
      calls.push(request)
      return new Response(request.headers.get("x-openmers-currency"), { status, headers })
    },
    waitUntil: () => {},
  })
  const get = async (currency: string, extra: Record<string, string> = {}, path = "product") => {
    const request = new Request(`https://api.test/api/catalog/${path}?slug=x`, {
      headers: { "x-openmers-currency": currency, ...extra },
    })
    return (await read(request)).text()
  }
  return { get, calls, entries }
}

it("answers a repeated read without the API, one copy per currency, with its tags", async () => {
  const { get, calls, entries } = setup()
  expect([await get("USD"), await get("TRY")]).toEqual(["USD", "TRY"])
  expect([await get("USD", { cookie: "om_c=cart" }), await get("TRY")]).toEqual(["USD", "TRY"])
  expect(calls).toHaveLength(2)
  expect(calls[0]?.headers.get("x-openmers-front-cache")).toBe("1")
  expect([...entries.values()][0]?.headers.get("cache-tag")).toBe("catalog")
})

it("never shares a signed-in, private, failed or cookie-setting answer", async () => {
  const signedIn = setup()
  await signedIn.get("USD", { cookie: "om_c=cart; om_s=token" })
  await signedIn.get("USD", { authorization: "Bearer x" })
  expect(signedIn.entries.size).toBe(0)
  for (const { get, entries } of [
    setup({ "cache-control": "private, no-store" }),
    setup({ ...PUBLIC, "set-cookie": "a=b" }),
    setup(PUBLIC, 404),
  ]) {
    await get("USD")
    expect(entries.size).toBe(0)
  }
})

it("asks once more when the API could not answer", async () => {
  const answers = [new Response("", { status: 503 }), new Response("ok", { headers: PUBLIC })]
  const read = edgeReads({
    cache: { match: async () => undefined, put: async () => {} },
    fetchApi: async () => answers.shift() ?? new Response("", { status: 503 }),
    waitUntil: () => {},
  })
  const get = () => read(new Request("https://api.test/api/catalog/menu"))
  expect((await get()).status).toBe(200)
  expect((await get()).status).toBe(503)
})
