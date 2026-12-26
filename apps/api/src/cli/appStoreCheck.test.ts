import { cpSync, mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs"
import { tmpdir } from "node:os"
import { join } from "node:path"
import { afterEach, expect, it } from "vitest"
import { checkAppStore } from "./appStoreCheck"

const dirs: string[] = []
afterEach(() => {
  for (const dir of dirs.splice(0)) rmSync(dir, { recursive: true })
})

const listing = {
  publisher: "acme",
  source: "https://github.com/acme/depot",
  version: "1.0.0",
  license: "MIT",
  about: { en: "Keeps notes about orders in the depot." },
}
const manifest = { name: "Depot", functions: { add: { file: "add.js" } } }
const FILES = {
  "app.json": JSON.stringify(manifest),
  "add.js": "export default async () => 1",
  "listing.json": JSON.stringify(listing),
}

function store(files: Record<string, string>, from?: string) {
  const root = mkdtempSync(join(tmpdir(), "app-store-"))
  dirs.push(root)
  if (from) cpSync(from, root, { recursive: true })
  mkdirSync(join(root, "apps/depot"), { recursive: true })
  for (const [name, text] of Object.entries(files)) writeFileSync(join(root, "apps", name), text)
  return root
}
const put = (files: Record<string, string>) =>
  Object.fromEntries(Object.entries(files).map(([name, text]) => [`depot/${name}`, text]))

it("lets a sound app of its publisher in and says what it may do", async () => {
  const base = store({})
  const rights = JSON.stringify({ ...manifest, permissions: ["orders:read"] })
  const root = store(put({ ...FILES, "app.json": rights }))
  rmSync(join(base, "apps/depot"), { recursive: true })
  const { problems, report } = await checkAppStore({ root, base, author: "Acme" })
  expect(problems).toEqual([])
  expect(report).toContain("May use: orders:read")
})

it("refuses other files, broken code and own controls", async () => {
  const page = "export default () => <button>x</button>"
  const broken = JSON.stringify({ ...manifest, page: { file: "page.tsx" } })
  const root = store(
    put({ ...FILES, "app.json": broken, "page.tsx": page, "run.sh": "x", "add.js": "export {" }),
  )
  const { problems } = await checkAppStore({ root })
  expect(problems.join("\n")).toMatch(/run\.sh is not a file/)
  expect(problems.join("\n")).toMatch(/add\.js/)
  expect(problems.join("\n")).toMatch(/instead of <button>/)
})

it("asks for a higher version, and takes changes only from the publisher or a maintainer", async () => {
  const base = store(put(FILES))
  const more = JSON.stringify({ ...manifest, permissions: ["orders:write"] })
  const root = store(put({ "app.json": more }), base)
  const check = (author: string) =>
    checkAppStore({ root, base, author, maintainers: ["keeper"] }).then((r) => r.problems)
  expect(await check("acme")).toEqual([
    "depot: its files changed, so its version has to be above 1.0.0",
  ])
  writeFileSync(
    join(root, "apps/depot/listing.json"),
    JSON.stringify({ ...listing, version: "1.0.1", publisher: "mallory" }),
  )
  expect(await check("mallory")).toEqual(["depot: only acme may send this app, not mallory"])
  expect(await check("keeper")).toEqual([])
  const { report } = await checkAppStore({ root, base })
  expect(report).toContain("**orders:write (new)**")
  rmSync(join(root, "apps/depot"), { recursive: true })
  mkdirSync(join(root, "apps/other"))
  expect((await check("mallory")).join()).toContain("only a maintainer takes an app out")
})

it("needs nobody for a new version that may do nothing new", async () => {
  const base = store(put(FILES))
  const next = (more: object, over: object = {}) => {
    const root = store(
      put({
        "app.json": JSON.stringify({ ...manifest, ...more }),
        "add.js": "export default async () => 2",
        "listing.json": JSON.stringify({ ...listing, version: "1.0.1", ...over }),
      }),
      base,
    )
    return checkAppStore({ root, base }).then(({ updatesOnly }) => updatesOnly)
  }
  expect(await next({})).toBe(true)
  expect(await next({ permissions: ["orders:read"] })).toBe(false)
  expect(await next({}, { publisher: "mallory" })).toBe(false)
  expect(await next({}, { version: "1.0.0" })).toBe(false)
  expect((await checkAppStore({ root: base, base })).updatesOnly).toBe(false)
  const added = store(put(FILES))
  rmSync(join(added, "apps/depot"), { recursive: true })
  expect((await checkAppStore({ root: base, base: added })).updatesOnly).toBe(false)
})
