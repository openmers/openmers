import {
  applyDraft,
  createDraft,
  editDraft,
  loadDraftCode,
  loadLiveCode,
  type StoreAppCode,
} from "@openmers/core"
import { afterAll, afterEach, describe, expect, it } from "vitest"
import { backgroundAdminContext } from "../../rpc/background"
import { addAdmin, closeAll, harness, NOW } from "../agent/__testing__/harness"
import { testCodeRunner } from "./__testing__/codeRunner"
import { runFunction } from "./runFunction"

const codeRunner = testCodeRunner()
afterAll(() => codeRunner.close())
afterEach(closeAll)

const app = (body: string, more: object = {}) => ({
  "app.json": JSON.stringify({ name: "Notes", functions: { run: { file: "run.js" } }, ...more }),
  "run.js": `export default async (input, { store }) => { ${body} }`,
})

describe("functions of a small app", () => {
  const setup = async () => {
    const h = await harness()
    const platform = { ...h.platform, codeRunner }
    const contextOf = async (adminUserId: number) => {
      const commerce = {} as never
      const input = { adminUserId, channelId: 1, now: NOW, commerce }
      const context = await backgroundAdminContext(platform, input)
      if (!context) throw new Error("no such admin")
      return context
    }
    const ctx = { platform, now: NOW, actor: { type: "admin" as const, id: 1 } }
    const draft = async (files: Record<string, string>) => {
      const { publicId } = await createDraft(ctx, { key: "notes" })
      return { publicId, ...(await editDraft(ctx, { publicId, files })) }
    }
    const run = async (code: StoreAppCode, input: unknown = null, adminUserId = 1) =>
      runFunction(await contextOf(adminUserId), code, { name: "run", input })
    const live = async (files: Record<string, string>) => {
      await applyDraft(ctx, await draft(files))
      return loadLiveCode(platform, "notes")
    }
    const trial = async (files: Record<string, string>) =>
      loadDraftCode(platform, (await draft(files)).publicId)
    return { h, run, live, trial, platform }
  }

  it("reads and changes the shop within its permissions, under the admin's name", async () => {
    const { h, run, live } = await setup()
    const tag = `return store("postTags.create", { translations: [{ lang: "en", name: "Depot", slug: "depot" }] })`
    const code = await live(app(tag, { permissions: ["pages:write"] }))
    expect(code.appliedByAdminId).toBe(1)
    expect(await run(code)).toMatchObject({ ok: true })
    const row = h.sqlite.write
      .prepare("SELECT actor_id, request_id FROM audit_log ORDER BY rowid DESC LIMIT 1")
      .get()
    expect(row).toMatchObject({ actor_id: 1, request_id: expect.stringMatching(/^app-notes-/) })
  })

  it.each([
    ["a permission it did not ask for", `return store("orders.list", {})`, /needs "orders:read"/],
    ["people and keys", `return store("apiKeys.list", {})`, /needs "apiKeys:read"/],
    ["a call that is not there", `return store("orders.steal", {})`, /no such call/],
    [
      "a kind of record it did not list",
      `return store("records.put", { type: "x", key: "a", data: 1 })`,
      /lists no records "x"/,
    ],
    ["wrong input to the shop", `return store("products.get", {})`, /publicId|id/],
    ["wrong input", `return store("records.get", { type: "note" })`, /invalid input: key/],
    [
      "a loop of calls",
      `for (;;) await store("records.list", { type: "note" })`,
      /more than 200 calls/,
    ],
  ])("refuses %s", async (_name, body, message) => {
    const { run, live } = await setup()
    const files = app(body, { permissions: ["products:read"], records: ["note"] })
    const result = await run(await live(files))
    expect(result).toMatchObject({ ok: false, error: "FAILED" })
    expect((result as { message: string }).message).toMatch(message)
  })

  it("knows who uses it, and that nobody does when the clock runs it", async () => {
    const { live, platform } = await setup()
    const code = await live(app(`return store("me")`))
    const input = { adminUserId: 1, channelId: 1, now: NOW, commerce: {} as never }
    const context = (await backgroundAdminContext(platform, input)) as never
    const by = async (unattended: boolean) =>
      runFunction(context, code, { name: "run", input: null, unattended })
    expect(await by(false)).toMatchObject({ output: { name: "Owner" } })
    expect(await by(true)).toMatchObject({ output: null })
  })

  it("never does more than the person behind it, super admin or not", async () => {
    const { h, run, live } = await setup()
    const limited = { code: "reader", email: "r@example.com", password: "reader-password-1" }
    await addAdmin(h.sqlite, { ...limited, permissions: ["products:read"] })
    const code = await live(
      app(`return store("orders.list", {})`, { permissions: ["orders:read"] }),
    )
    expect(await run(code)).toMatchObject({ ok: true })
    expect(await run(code, null, 2)).toMatchObject({ ok: false, error: "FAILED" })
  })

  it("can only read the shop while it is a draft, and keeps its records apart", async () => {
    const { run, live, trial } = await setup()
    const extra = { permissions: ["pages:write", "pages:read"], records: ["note"] }
    const write = await trial(
      app(`return store("postTags.create", { name: "a", slug: "a" })`, extra),
    )
    expect(await run(write)).toMatchObject({
      ok: false,
      message: expect.stringMatching(/can only read/),
    })
    const read = await trial(app(`return store("postTags.list", {})`, extra))
    expect(await run(read)).toMatchObject({ ok: true })

    const note = `if (input) await store("records.put", { type: "note", key: "a", data: input })
      return (await store("records.get", { type: "note", key: "a" }))?.data ?? null`
    expect(await run(await trial(app(note, extra)), "trial")).toMatchObject({ output: "trial" })
    expect(await run(await live(app(note, extra)))).toMatchObject({ output: null })
  })

  it("says so when the server cannot run apps", async () => {
    const { h, live, platform } = await setup()
    const code = await live(app("return 1"))
    const input = { adminUserId: 1, channelId: 1, now: NOW, commerce: {} as never }
    const context = await backgroundAdminContext(h.platform, input)
    expect(platform.codeRunner).toBeDefined()
    await expect(
      runFunction(context as never, code, { name: "run", input: null }),
    ).rejects.toMatchObject({ code: "OFF" })
  })
})
