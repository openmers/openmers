import { catalogSchema, filesDigest } from "@openmers/contract/appCatalog"
import { expect, it, vi } from "vitest"
import { archive, entry } from "./testArchive"
import { createStore } from "./worker"

const listing = {
  publisher: "acme",
  source: "https://github.com/acme/depot",
  version: "1.0.0",
  license: "MIT",
  about: { en: "Keeps notes about <orders> in the depot.", tr: "Depodaki siparişlere not tutar." },
}
const MANIFEST = JSON.stringify({ name: "Depot", permissions: ["orders:read"] })
const LONG = `${"deep/".repeat(25)}part.js`

function setup(more: object = {}) {
  const github = vi.fn(async (_url: string) => {
    const path = `repo-main/apps/depot/${LONG}`
    const pax = `${path.length + 10} path=${path}\n`
    const files = {
      "README.md": "hi",
      "apps/broken/app.json": "{",
      "apps/depot/README.md": "hi",
      "apps/depot/app.json": MANIFEST,
      "apps/depot/listing.json": JSON.stringify({ ...listing, ...more }),
    }
    const special = [
      entry("pax_global_header", "52 comment=a1\n", "g"),
      entry("repo-main/apps/", "", "5"),
      entry("repo-main/apps/depot/link.js", "", "2"),
      entry("x", pax, "x"),
      entry(path, "long"),
    ]
    return new Response(archive(files, special))
  })
  const answer = createStore(github as unknown as typeof fetch)
  const get = (path: string, now = 0) =>
    answer(new Request(`https://apps.openmers.com${path}`), now)
  return { github, get }
}

it("lists the approved apps and gives exactly their files", async () => {
  vi.spyOn(console, "error").mockReturnValue()
  const { get } = setup()
  const { apps } = catalogSchema.parse(await (await get("/index.json")).json())
  expect(apps.map(({ key }) => key)).toEqual(["depot"])
  const files = { "app.json": MANIFEST, [LONG]: "long" }
  expect(apps[0]?.digest).toBe(await filesDigest(files))
  expect(await (await get(`/files/depot/${apps[0]?.digest}.json`)).json()).toEqual({ files })
  expect((await get(`/files/depot/${"0".repeat(64)}.json`)).status).toBe(404)
})

it("shows pages in both languages, with the texts escaped", async () => {
  vi.spyOn(console, "error").mockReturnValue()
  const { get } = setup()
  expect(await (await get("/?q=depot")).text()).toContain("about &lt;orders&gt; in")
  expect(await (await get("/?q=nothing")).text()).toContain("No app fits")
  const page = await (await get("/tr/depot")).text()
  expect(page).toContain("Depodaki siparişlere not tutar.")
  expect(page).toContain("orders:read")
  expect((await get("/nope")).status).toBe(404)
})

it("keeps a withdrawn app readable for the shops that have it, but gives no files", async () => {
  vi.spyOn(console, "error").mockReturnValue()
  const { get } = setup({ withdrawn: "It loses notes." })
  const { apps } = catalogSchema.parse(await (await get("/index.json")).json())
  expect(apps[0]?.withdrawn).toBe("It loses notes.")
  expect((await get(`/files/depot/${apps[0]?.digest}.json`)).status).toBe(404)
  expect(await (await get("/")).text()).not.toContain("acme")
  expect(await (await get("/depot")).text()).toContain("It loses notes.")
})

it("asks GitHub every five minutes, and goes on with the last list when it is silent", async () => {
  vi.spyOn(console, "error").mockReturnValue()
  const { github, get } = setup()
  await get("/")
  await get("/index.json", 60_000)
  expect(github).toHaveBeenCalledTimes(1)
  github.mockResolvedValue(new Response("no", { status: 503 }))
  expect((await get("/index.json", 600_000)).status).toBe(200)
  expect(github).toHaveBeenCalledTimes(2)
  const cold = createStore(github as unknown as typeof fetch)
  expect((await cold(new Request("https://apps.openmers.com/index.json"), 0)).status).toBe(503)
})
