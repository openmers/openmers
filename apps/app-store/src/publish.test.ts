import { afterEach, beforeEach, expect, it, vi } from "vitest"
import { archive } from "./testArchive"
import { createStore } from "./worker"

beforeEach(() => void vi.spyOn(console, "error").mockReturnValue())
afterEach(() => vi.restoreAllMocks())

const SITE = "https://apps.openmers.com"
const MANIFEST = JSON.stringify({ name: "Depot", permissions: ["orders:read"] })
const listed = {
  publisher: "acme",
  source: "https://github.com/acme/depot",
  version: "1.0.0",
  license: "MIT",
  about: { en: "Keeps notes about orders in the depot." },
}
const repo = (name: string, more: object = {}) => ({
  full_name: name,
  private: false,
  default_branch: "main",
  html_url: `https://github.com/${name}`,
  owner: { login: name.split("/")[0] },
  license: { spdx_id: "MIT" },
  permissions: { push: true },
  ...more,
})

async function setup() {
  const pair = await crypto.subtle.generateKey(
    {
      name: "RSASSA-PKCS1-v1_5",
      hash: "SHA-256",
      modulusLength: 2048,
      publicExponent: new Uint8Array([1, 0, 1]),
    },
    true,
    ["sign", "verify"],
  )
  const der = new Uint8Array(await crypto.subtle.exportKey("pkcs8", pair.privateKey))
  const privateKey = `-----BEGIN PRIVATE KEY-----\n${btoa(String.fromCharCode(...der))}\n-----END PRIVATE KEY-----`
  const state = {
    repositories: [repo("acme/depot"), repo("acme/secret", { private: true })],
    files: { "app.json": MANIFEST, "add.js": "1", "README.md": "hi" } as Record<string, string>,
    pulls: [] as object[],
    calls: [] as { method: string; url: string; token: string | null; body: unknown }[],
  }
  const answers: [RegExp, () => unknown][] = [
    [/login\/oauth\/access_token$/, () => ({ access_token: "user-token" })],
    [/\/user$/, () => ({ login: "ada" })],
    [/\/user\/installations\?/, () => ({ installations: [{ id: 7 }] })],
    [/\/user\/installations\/7\/repositories/, () => ({ repositories: state.repositories })],
    [/\/repos\/acme\/[\w-]+\/commits\/main$/, () => ({ sha: "c".repeat(40) })],
    [/\/repos\/openmers\/apps\/installation$/, () => ({ id: 9 })],
    [/\/installations\/9\/access_tokens$/, () => ({ token: "bot-token" })],
    [/\/pulls\?/, () => state.pulls],
    [/\/git\/ref\/heads\/main$/, () => ({ object: { sha: "main" } })],
    [/\/git\/commits\/main$/, () => ({ tree: { sha: "root" } })],
    [/\/git\/(trees|commits)$/, () => ({ sha: "new" })],
    [/\/git\/refs(\/|$)/, () => ({ object: { sha: "new" } })],
    [
      /\/pulls(\/\d+)?$/,
      () => ({ number: 3, html_url: "https://github.com/x", title: "t", head: { ref: "r" } }),
    ],
  ]
  const load = (async (url: string, init: RequestInit = {}) => {
    const headers = new Headers(init.headers)
    const body = init.body ? JSON.parse(String(init.body)) : null
    const token = headers.get("authorization")
    state.calls.push({ method: init.method ?? "GET", url, token, body })
    if (url.includes("openmers/apps/tar.gz")) {
      const entry = { "app.json": MANIFEST, "listing.json": JSON.stringify(listed) }
      return new Response(
        archive(Object.fromEntries(Object.entries(entry).map(([k, v]) => [`apps/depot/${k}`, v]))),
      )
    }
    if (url.includes("/tarball/")) {
      const location = "https://codeload.github.com/acme/depot/x"
      return new Response(null, { status: 302, headers: { location } })
    }
    if (url.startsWith("https://codeload.github.com/")) return new Response(archive(state.files))
    const found = answers.find(([pattern]) => pattern.test(url))
    return found ? Response.json(found[1]()) : new Response("{}", { status: 404 })
  }) as unknown as typeof fetch
  const answer = createStore(load, {
    clientId: "id",
    clientSecret: "secret",
    slug: "openmers-app-store",
    bot: { appId: "1", privateKey },
    sessionSecret: "s",
  })
  const get = (path: string, cookie = "", now = 0) =>
    answer(new Request(SITE + path, { headers: { cookie } }), now)
  const send = (fields: Record<string, string>, cookie: string, origin = SITE) => {
    const body = new URLSearchParams({
      repository: "acme/depot",
      folder: "",
      key: "depot",
      version: "1.1.0",
      license: "MIT",
      aboutEn: "Keeps notes about orders in the depot.",
      aboutTr: "",
      ...fields,
    })
    const headers = { cookie, origin }
    return answer(new Request(`${SITE}/publish/send`, { method: "POST", headers, body }), 0)
  }
  const cookieOf = (response: Response, name: string) =>
    response.headers
      .getSetCookie()
      .find((cookie) => cookie.startsWith(`__Host-${name}=`))
      ?.split(";")[0] ?? ""
  const signIn = async (from = "/publish") => {
    const start = await get(`${from}/start`)
    const to = new URL(start.headers.get("location") ?? "")
    const back = `/publish/callback?code=x&state=${to.searchParams.get("state")}`
    return cookieOf(await get(back, cookieOf(start, "start")), "user")
  }
  return { state, get, send, signIn }
}

it("signs in only the browser that started, and shows the repositories it was given", async () => {
  const { get, signIn } = await setup()
  const start = await get("/publish/start")
  expect(start.headers.get("location")).toMatch(/^https:\/\/github\.com\/login\/oauth\/authorize\?/)
  const forged = await get("/publish/callback?code=x&state=other", "")
  expect(forged.headers.get("location")).toBe("/publish?failed=1")
  const user = await signIn()
  expect(user).not.toContain("user-token")
  const page = await get("/tr/publish", user)
  expect(page.headers.get("cache-control")).toBe("no-store")
  const html = await page.text()
  expect(html).toContain('href="/tr/publish/acme/depot"')
  expect(html).not.toContain('href="/tr/publish/acme/secret"')
  expect(await (await get("/publish", user, 9 * 3_600_000)).text()).toContain(
    "Continue with GitHub",
  )
})

it("sends exactly the app's files for approval, as the bot, and keeps the token from the file server", async () => {
  const { state, get, send, signIn } = await setup()
  const user = await signIn()
  const form = await (await get("/publish/acme/depot", user)).text()
  expect(form).toContain("In the store now: 1.0.0")
  const sent = await send({ aboutTr: "Depodaki siparişlere not tutar." }, user)
  expect(sent.headers.get("location")).toBe("/publish?sent=1")
  const [files, folder] = state.calls.filter(({ url }) => url.endsWith("/git/trees"))
  const { tree } = (files?.body ?? { tree: [] }) as { tree: { path: string; content: string }[] }
  expect(tree.map(({ path }) => path)).toEqual(["app.json", "add.js", "listing.json"])
  expect(JSON.parse(tree[2]?.content ?? "")).toMatchObject({ publisher: "acme", version: "1.1.0" })
  expect(folder?.body).toMatchObject({ base_tree: "root", tree: [{ path: "apps/depot" }] })
  expect(state.calls.at(-1)).toMatchObject({
    method: "POST",
    token: "Bearer bot-token",
    body: { head: "submit/acme/depot", base: "main" },
  })
  const downloads = state.calls.filter(({ url }) => url.startsWith("https://codeload"))
  expect(downloads.every(({ token }) => token === null)).toBe(true)
})

it("refuses another site, a repository that was not given, someone else's app and an old version", async () => {
  const { state, send, signIn } = await setup()
  const user = await signIn()
  const wrote = () => state.calls.some(({ url }) => url.includes("/git/"))
  expect((await send({}, user, "https://evil.test")).status).toBe(403)
  expect(await (await send({ repository: "other/app" }, user)).text()).toContain("not among those")
  expect(await (await send({ repository: "acme/secret" }, user)).text()).toContain("Private")
  expect(await (await send({ version: "1.0.0" }, user)).text()).toContain("above 1.0.0")
  expect(await (await send({ key: "Bad Key" }, user)).text()).toContain("check this field")
  expect(await (await send({ aboutEn: "short" }, user)).text()).toContain("check this field")
  state.repositories = [repo("acme/depot", { owner: { login: "mallory" } })]
  expect(await (await send({}, user)).text()).toContain("by acme")
  state.repositories = [repo("acme/depot", { permissions: { push: false } })]
  expect(await (await send({}, user)).text()).toContain("not among those")
  expect(wrote()).toBe(false)
})

it("comes back from choosing repositories in the visitor's language, and offers a short name", async () => {
  const { state, get, signIn } = await setup()
  const user = await signIn("/tr/publish")
  const back = await get("/publish?setup_action=install", user)
  expect(back.headers.get("location")).toBe("/tr/publish")
  state.repositories = [repo("acme/openmers-labels")]
  const form = await (await get("/publish/acme/openmers-labels", user)).text()
  expect(form).toContain('value="labels"')
})

it("asks which app when a repository has several", async () => {
  const { state, get, signIn } = await setup()
  state.files = { "one/app.json": MANIFEST, "two/app.json": MANIFEST }
  const user = await signIn()
  const html = await (await get("/publish/acme/depot", user)).text()
  expect(html).toContain("?folder=one")
  expect(await (await get("/publish/acme/depot?folder=two", user)).text()).toContain('value="two"')
})
