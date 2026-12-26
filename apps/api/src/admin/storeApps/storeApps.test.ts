import { parseManifest, rightsFor } from "@openmers/core"
import { afterAll, afterEach, describe, expect, it } from "vitest"
import { addAdmin, closeAll, harness } from "../agent/__testing__/harness"
import { testCodeRunner } from "./__testing__/codeRunner"
import { lookAt } from "./look"
import { uiProblems } from "./uiProblems"

const codeRunner = testCodeRunner()
afterAll(() => codeRunner.close())
afterEach(closeAll)

const manifest = {
  name: "Depot notes",
  permissions: ["orders:read"],
  records: ["note"],
  functions: { add: { file: "add.js" } },
  page: { file: "page.tsx" },
}
const FILES = {
  "app.json": JSON.stringify(manifest),
  "add.js": `export default async (text, { store, log }) => {
    log("adding"); await store("records.put", { type: "note", key: "1", data: text })
    return (await store("records.list", { type: "note" })).length
  }`,
  "page.tsx": `import { shop } from "@openmers/app"
    import { Row } from "./parts/row"
    export default function Page() { return <Row onClick={() => shop.run("add", "x")} /> }`,
  "parts/row.tsx": `import { Button } from "@openmers/ui"
    export const Row = (p: { onClick(): void }) => <Button onClick={p.onClick}>Add</Button>`,
}
const asList = (files: Record<string, string | null>) =>
  Object.entries(files).map(([name, text]) => ({ name, text }))

describe("admin.storeApps", () => {
  const setup = async () => {
    const h = await harness()
    h.platform.codeRunner = codeRunner
    const draft = async (files: Record<string, string | null>, extra: object = {}) => {
      const { body } = await h.call("storeApps/drafts/create", { key: "depot", ...extra })
      const id = body.id as string
      const written = await h.call("storeApps/drafts/files/write", { id, files: asList(files) })
      return { id, revision: written.body.revision, problems: written.body.problems as string[] }
    }
    const login = async (code: string, permissions: string[]) => {
      const who = { email: `${code}@example.com`, password: `${code}-password-1` }
      await addAdmin(h.sqlite, { code, ...who, permissions })
      expect((await h.call("auth/login", who)).status).toBe(200)
    }
    return { ...h, draft, login }
  }

  it("goes from a draft over its review to a live app with a page", async () => {
    const { call, draft } = await setup()
    const { id, revision, problems } = await draft(FILES)
    expect(problems).toEqual([])
    const tried = await call("storeApps/drafts/try", { id, run: "add", input: "hi" })
    expect(tried.body).toMatchObject({ ok: true, output: 1, logs: ["adding"] })

    const review = (await call("storeApps/drafts/review", { id })).body
    expect(review).toMatchObject({
      revision,
      liveVersion: null,
      outdated: false,
      permissions: { added: ["orders:read"], removed: [], kept: [] },
      functions: ["add"],
      hasPage: true,
    })
    expect(review.changes.map((c: { name: string }) => c.name)).toEqual(Object.keys(FILES).sort())
    expect((await call("storeApps/drafts/apply", { id, revision })).body).toEqual({ version: 1 })

    const { body } = await call("storeApps/list")
    expect(body).toMatchObject({
      available: true,
      items: [{ key: "depot", name: "Depot notes", currentVersion: 1, hasPage: true, drafts: [] }],
    })
    const page = (await call("storeApps/page", { target: { key: "depot" } })).body
    expect(page.entry).toBe("page.tsx")
    expect(Object.keys(page.modules).sort()).toEqual(["page.tsx", "parts/row.tsx"])
    expect(page.modules["page.tsx"]).toContain("require('@openmers/app')")
    const target = { key: "depot" }
    // the trial note did not follow the app
    expect((await call("storeApps/run", { target, run: "add", input: "b" })).body.output).toBe(1)
  })

  it("shows only what changed, and the rights that come on top", async () => {
    const { call, draft } = await setup()
    await call("storeApps/drafts/apply", await draft(FILES))
    const more = { ...manifest, permissions: ["stock:read"], functions: {} }
    const { id } = await draft({ "app.json": JSON.stringify(more), "add.js": null })
    const { body } = await call("storeApps/drafts/review", { id })
    expect(body.changes).toEqual([
      { name: "add.js", before: FILES["add.js"], after: null },
      { name: "app.json", before: FILES["app.json"], after: JSON.stringify(more) },
    ])
    expect(body.permissions).toEqual({ added: ["stock:read"], removed: ["orders:read"], kept: [] })
  })

  it("names what is wrong in the files", async () => {
    const { call, draft } = await setup()
    const { id, revision, problems } = await draft({
      ...FILES,
      "add.js": "export default (",
      "page.tsx": `import x from "lodash"; import y from "./gone"; export default () => <b>{x}{y}</b>`,
    })
    expect(problems).toHaveLength(3)
    expect(problems.join("\n")).toMatch(/add\.js/)
    expect(problems.join("\n")).toMatch(/"lodash" is not available; use react/)
    expect(problems.join("\n")).toMatch(/no file for import ".\/gone"/)
    expect((await call("storeApps/drafts/apply", { id, revision })).status).toBe(400)
  })

  it("lets a page use approved libraries, and upload only when that was reviewed", async () => {
    const { call, draft } = await setup()
    const page = `import Editor from "@editorjs/editorjs"; import { shop } from "@openmers/app"
      import { Input } from "@openmers/ui"
       export default () => <Input onChange={(e) => shop.upload(e.target.files[0])} title={typeof Editor} />`
    const without = await draft({ ...FILES, "page.tsx": page })
    expect(without.problems).toEqual([expect.stringMatching(/shop\.upload needs "media:write"/)])
    const permissions = [...manifest.permissions, "media:write"]
    const files = {
      ...FILES,
      "app.json": JSON.stringify({ ...manifest, permissions }),
      "page.tsx": page,
    }
    const { id, revision, problems } = await draft(files)
    expect(problems).toEqual([])
    const opened = async (target: object) => (await call("storeApps/page", { target })).body.uploads
    expect(await opened({ draft: id })).toBe(false)
    await call("storeApps/drafts/apply", { id, revision })
    expect(await opened({ key: "depot" })).toBe(true)
  })

  it("lets only people with the app's own permissions open it", async () => {
    const { call, draft, login } = await setup()
    await call("storeApps/drafts/apply", await draft(FILES))
    const { id } = await draft(FILES)
    await login("packer", ["products:read"])
    expect((await call("storeApps/page", { target: { key: "depot" } })).status).toBe(403)
    expect((await call("storeApps/menu")).body.items).toEqual([])
    const target = { key: "depot" }
    expect((await call("storeApps/run", { target, run: "add", input: 1 })).status).toBe(403)
    await login("clerk", ["orders:read"])
    expect((await call("storeApps/menu")).body.items).toEqual([
      { key: "depot", name: "Depot notes", icon: { glyph: "blocks", color: "gray" }, version: 1 },
    ])
    expect((await call("storeApps/page", { target: { key: "depot" } })).status).toBe(200)
    expect((await call("storeApps/page", { target: { draft: id } })).status).toBe(403)
    expect((await call("storeApps/list")).status).toBe(403)
  })

  it("does not let someone apply an app with rights they do not have", async () => {
    const { call, draft, login, sqlite } = await setup()
    const { id, revision } = await draft(FILES)
    await login("dev", ["apps:read", "apps:write"])
    sqlite.write.prepare("UPDATE admin_role_assignments SET channel_id = NULL").run()
    expect((await call("storeApps/drafts/review", { id })).status).toBe(200)
    expect((await call("storeApps/drafts/apply", { id, revision })).status).toBe(403)
  })

  it("counts giving store credit as a right over customers", () => {
    const rights = (buyers: object) =>
      rightsFor(
        parseManifest(JSON.stringify({ name: "A", permissions: ["orders:read"], buyers }), []),
      )
    expect(rights({ mail: true })).toEqual(["orders:read"])
    expect(rights({ credit: { dailyMax: 100 } })).toEqual(["orders:read", "customers:write"])
  })

  it("hands the agent what a browser saw, only for the files the draft has now", async () => {
    const { call, draft, platform } = await setup()
    const { id, revision } = await draft(FILES)
    const page = (await call("storeApps/page", { target: { draft: id } })).body
    expect(page.revision).toBe(revision)
    const waiting = call("storeApps/drafts/look", { id })
    // a browser answers only once the look has begun
    await new Promise((resolve) => setTimeout(resolve, 300))
    const report = { id, revision, text: "Depot notes", errors: ["oops"] }
    await call("storeApps/drafts/seen", report)
    expect((await waiting).body).toEqual({ shown: true, text: "Depot notes", errors: ["oops"] })
    // the clock of this test stands still, so the same report is not taken twice
    expect(await lookAt(platform, id, 50)).toMatchObject({ shown: false, text: "" })
    const { id: other } = await draft(FILES)
    await call("storeApps/drafts/seen", { ...report, id: other, revision: 0 })
    expect(await lookAt(platform, other, 50)).toMatchObject({ shown: false })
  })

  it("pauses an app and lets it run again", async () => {
    const { call, draft } = await setup()
    await call("storeApps/drafts/apply", await draft(FILES))
    await call("storeApps/setEnabled", { key: "depot", enabled: false })
    expect((await call("storeApps/page", { target: { key: "depot" } })).status).toBe(404)
    await call("storeApps/setEnabled", { key: "depot", enabled: true })
    expect((await call("storeApps/page", { target: { key: "depot" } })).status).toBe(200)
    expect((await call("storeApps/setEnabled", { key: "gone", enabled: true })).status).toBe(404)
  })
})

describe("the look of apps", () => {
  it("lets pages use the controls of @openmers/ui only", () => {
    const page = (body: string) => ({
      "page.tsx": `import { Button } from "@openmers/ui"\nexport default () => <div>${body}</div>`,
    })
    expect(uiProblems(page("<Button>Go</Button>"))).toEqual([])
    expect(uiProblems(page(`<button type="button">Go</button><h1>Hi</h1>`))).toEqual([
      "page.tsx: use Button of @openmers/ui instead of <button>",
      "page.tsx: use Heading of @openmers/ui instead of <h1>",
    ])
    const inShop = {
      "app.json": JSON.stringify({ name: "Shown", storefront: { cart: { file: "cart.tsx" } } }),
      "cart.tsx": `import { BarChart } from "recharts"
        export default ({ state }) => <p onClick={() => document.title = state.window.x}><BarChart /></p>`,
    }
    expect(uiProblems(inShop)).toEqual([
      "cart.tsx: recharts works in the admin only, not in what visitors see",
      "cart.tsx: there is no document in what visitors see",
    ])
  })
})

describe("the guide for writing apps", () => {
  it("lists built-in switches, events and calls from the code, and its example works", async () => {
    const h = await harness()
    const { text } = (await h.call("storeApps/guide/get")).body as { text: string }
    expect(text).toContain("- reviews_settings_update:")
    expect(text).toContain("- wishlist_settings_update:")
    expect(text).toMatch(/- orders:read: .*orders\.list/)
    expect(text).toMatch(/orders\.cancel\*/)
    expect(text).not.toMatch(/apiKeys|admins\.|roles\./)

    const example = text.slice(text.indexOf("## Example"), text.indexOf("## On a computer"))
    const part = (name: string, next?: string) =>
      example.slice(
        example.indexOf(`${name} `) + name.length + 1,
        next ? example.indexOf(`\n${next} `) : undefined,
      )
    const names = [
      "app.json",
      "lib/note.ts",
      "functions/add.ts",
      "functions/list.ts",
      "admin/page.tsx",
    ]
    const files = Object.fromEntries(names.map((name, at) => [name, part(name, names[at + 1])]))
    const { id } = (await h.call("storeApps/drafts/create", { key: "example" })).body
    const written = await h.call("storeApps/drafts/files/write", { id, files: asList(files) })
    expect(written.body.problems).toEqual([])
  })
})
