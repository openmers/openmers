import { applyDraft, type CompatibilityInput, createDraft, editDraft } from "@openmers/core"
import { afterEach, describe, expect, it, vi } from "vitest"
import { closeAll, harness, NOW } from "../admin/agent/__testing__/harness"
import { main, parseUpgradeCheckArgs, runStoreAppsCheck, runUpgradeCheck } from "./upgradeCheck"

afterEach(closeAll)

const compatible: CompatibilityInput = {
  coreVersion: "1.4.2",
  nodeVersion: "22.1.0",
  nodeRange: ">=22",
  apps: [],
}

describe("parseUpgradeCheckArgs", () => {
  it("accepts --check and a bare invocation", () => {
    expect(parseUpgradeCheckArgs(["--check"])).toEqual({ check: true })
    expect(parseUpgradeCheckArgs([])).toEqual({ check: true })
  })

  it("rejects any other argument", () => {
    expect(() => parseUpgradeCheckArgs(["--apply"])).toThrow("unknown argument: --apply")
  })
})

describe("runUpgradeCheck", () => {
  it("returns 0 and logs the versions when compatible", () => {
    const log = vi.fn()
    const error = vi.fn()
    expect(runUpgradeCheck(compatible, log, error)).toBe(0)
    expect(log).toHaveBeenCalledWith("compatibility ok: core 1.4.2, node 22.1.0")
    expect(error).not.toHaveBeenCalled()
  })

  it("returns 1 and reports every incompatibility", () => {
    const error = vi.fn()
    const code = runUpgradeCheck(
      {
        ...compatible,
        nodeVersion: "18.0.0",
        apps: [{ name: "reviews", compatibility: "banana" }],
      },
      vi.fn(),
      error,
    )
    expect(code).toBe(1)
    expect(error).toHaveBeenCalledTimes(2)
    expect(error).toHaveBeenCalledWith(expect.stringContaining("node 18.0.0"))
    expect(error).toHaveBeenCalledWith(expect.stringContaining("app reviews"))
  })
})

describe("the shop's own apps", () => {
  it("names a call this version does not have, without needing the newest database", async () => {
    const { platform, sqlite } = await harness()
    const ctx = { platform, now: NOW, actor: { type: "admin" as const, id: 1 } }
    const { publicId } = await createDraft(ctx, { key: "old" })
    const manifest = { name: "Old", functions: { run: { file: "run.js" } } }
    const files = {
      "app.json": JSON.stringify(manifest),
      "run.js": `export default (input, { store }) => store("orders.gone", {})`,
    }
    await applyDraft(ctx, { publicId, ...(await editDraft(ctx, { publicId, files })) })
    sqlite.write.exec("ALTER TABLE store_apps DROP COLUMN failures")
    const error = vi.fn()
    expect(await runStoreAppsCheck(platform.db, vi.fn(), error)).toBe(1)
    expect(error).toHaveBeenCalledWith("app old: run.js: the shop has no call orders.gone")
  })
})

describe("main", () => {
  it("exits 2 on an unknown flag", async () => {
    const error = vi.fn()
    expect(await main(["--bogus"], vi.fn(), error, compatible)).toBe(2)
    expect(error).toHaveBeenCalledWith("unknown argument: --bogus")
  })

  it("exits 1 on an incompatible setup", async () => {
    expect(await main(["--check"], vi.fn(), vi.fn(), { ...compatible, coreVersion: "x" })).toBe(1)
  })
})
