import { filesDigest } from "@openmers/contract/appCatalog"
import {
  applyDraft,
  draftFromStore,
  loadLiveCode,
  reviewDraft,
  runOutboxOnce,
} from "@openmers/core"
import { afterAll, afterEach, expect, it, vi } from "vitest"
import { closeAll, harness } from "../agent/__testing__/harness"
import { testCodeRunner } from "./__testing__/codeRunner"
import { storeAppClock, storeAppHandlers } from "./jobs"
import { updateFromStore } from "./updateFromStore"

const codeRunner = testCodeRunner()
afterAll(() => codeRunner.close())
afterEach(async () => {
  vi.unstubAllGlobals()
  await closeAll()
})

const HOURLY = Date.UTC(2023, 10, 15, 14, 37)

/** A shop with version 1.0.0 of an app of the store, applied by its owner. */
async function shop() {
  const { platform: base, sqlite } = await harness()
  const purge = vi.fn(async () => undefined)
  const platform = { ...base, codeRunner, purge }
  const state = { version: "1.0.0", manifest: {} as object, code: "export default () => 1" }
  vi.stubGlobal("fetch", async (url: string) => {
    const files = {
      "app.json": JSON.stringify({
        name: "Log",
        functions: { run: { file: "run.js" } },
        ...state.manifest,
      }),
      "run.js": state.code,
    }
    if (String(url).includes("/files/")) return Response.json({ files })
    const app = {
      key: "log",
      name: "Log",
      icon: { glyph: "clock", color: "gray" },
      publisher: "acme",
      source: "https://github.com/acme/log",
      license: "MIT",
      version: state.version,
      about: { en: "Writes a line for every order." },
      permissions: [],
      services: [],
      withdrawn: null,
      digest: await filesDigest(files),
    }
    return Response.json({ apps: [app] })
  })
  const owner = { platform, now: HOURLY - 1, actor: { type: "admin" as const, id: 1 } }
  const { publicId } = await draftFromStore(owner, { app: "log" }, fetch)
  await applyDraft(owner, { publicId, revision: 0 })
  const release = (version: string, manifest: object, code = "export default () => 2") =>
    Object.assign(state, { version, manifest, code })
  const system = { platform, now: HOURLY, actor: { type: "system" as const } }
  const live = () => loadLiveCode(platform, "log")
  return { platform, sqlite, purge, release, system, live }
}

it("puts a new version live within the hour, in the name of who let the app in", async () => {
  const { platform, sqlite, purge, release, live } = await shop()
  release("1.1.0", {})
  await storeAppClock(platform, HOURLY)
  const handlers = storeAppHandlers({} as never)
  for (const _ of [1, 2]) await runOutboxOnce(platform, handlers, { now: HOURLY })
  const app = await live()
  expect(app.files["run.js"]).toBe("export default () => 2")
  expect(app.appliedByAdminId).toBe(1)
  expect(purge).toHaveBeenCalled()
  const audit = sqlite.write.prepare(
    "SELECT actor_type FROM audit_log WHERE action = 'storeApps:apply' ORDER BY rowid",
  )
  expect(audit.pluck().all()).toEqual(["admin", "system"])
})

it("lets a version that asks for more wait for a person", async () => {
  const { release, system, live } = await shop()
  release("1.1.0", { permissions: ["orders:read"] })
  const waits = await updateFromStore(system, { key: "log", unattended: true })
  expect(waits).toMatchObject({ version: null })
  expect((await reviewDraft(system, waits?.draft ?? "")).moreRights).toEqual(["orders:read"])
  expect((await live()).files["run.js"]).toBe("export default () => 1")
  // the next one asks for nothing new and does not wait for that one
  release("1.2.0", {}, "export default () => 3")
  expect(await updateFromStore(system, { key: "log" })).toMatchObject({ version: 2 })
  expect(await updateFromStore(system, { key: "log" })).toBeNull()
})

it("keeps the live version when the new one cannot work here", async () => {
  const { release, system, live } = await shop()
  release("1.1.0", {}, "export default {")
  expect(await updateFromStore(system, { key: "log" })).toMatchObject({ version: null })
  expect((await live()).files["run.js"]).toBe("export default () => 1")
})
