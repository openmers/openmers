import { describeOnTargets } from "@openmers/test-utils"
import { expect, it } from "vitest"
import { sqlitePlatform } from "../__testing__/sqlitePlatform"
import { applyDraft, rebaseDraft } from "./applyDraft"
import { createDraft, discardDraft, editDraft, loadDraft } from "./drafts"
import { readFiles } from "./files"
import { listStoreApps } from "./overview"
import { claimRecord, getRecord, listRecords, putRecord, updateRecord } from "./records"
import { reviewDraft } from "./review"

const NOW = 1_700_000_000_000
const manifest = (extra: object = {}) => JSON.stringify({ name: "Depot notes", ...extra })

describeOnTargets("store apps", (getDb) => {
  const setup = () => {
    const platform = sqlitePlatform(getDb())
    const ctx = { platform, now: NOW, actor: { type: "system" as const } }
    const open = async (files: Record<string, string | null>, version?: number) => {
      const { publicId } = await createDraft(ctx, { key: "depot-notes", version })
      const { revision } = await editDraft(ctx, { publicId, files })
      return { publicId, revision }
    }
    const text = async (publicId: string) =>
      readFiles(platform, (await loadDraft(ctx, publicId)).files)
    return { ctx, open, text }
  }

  it("applies what was reviewed, once", async () => {
    const { ctx, open } = setup()
    const draft = await open({ "app.json": manifest({ records: ["note"] }), "a.js": "1" })
    expect(await applyDraft(ctx, draft)).toEqual({ version: 1 })
    await expect(applyDraft(ctx, draft)).rejects.toMatchObject({ code: "CONFLICT" })
    const audits = getDb().prepare("SELECT action FROM audit_log").pluck().all()
    expect(audits.filter((action) => action === "storeApps:apply")).toHaveLength(1)
  })

  it("refuses a draft edited after the review", async () => {
    const { ctx, open } = setup()
    const reviewed = await open({ "app.json": manifest() })
    await editDraft(ctx, { publicId: reviewed.publicId, files: { "sneaky.js": "x" } })
    await expect(applyDraft(ctx, reviewed)).rejects.toMatchObject({ code: "CONFLICT" })
    expect(getDb().prepare("SELECT count(*) FROM store_app_versions").pluck().get()).toBe(0)
  })

  it("does not let an old draft overwrite a newer version; it is moved onto it", async () => {
    const { ctx, open, text } = setup()
    await applyDraft(ctx, await open({ "app.json": manifest(), "a.js": "1", "b.js": "1" }))
    const slow = await open({ "a.js": "mine", "c.js": "mine" })
    await applyDraft(ctx, await open({ "a.js": "theirs", "b.js": "theirs" }))
    await expect(applyDraft(ctx, slow)).rejects.toMatchObject({ code: "CONFLICT" })

    expect(await rebaseDraft(ctx, slow.publicId)).toEqual({ conflicts: ["a.js"] })
    expect(await text(slow.publicId)).toMatchObject({
      "a.js": "mine",
      "b.js": "theirs",
      "c.js": "mine",
    })
    const { revision } = await loadDraft(ctx, slow.publicId)
    expect(await applyDraft(ctx, { publicId: slow.publicId, revision })).toEqual({ version: 3 })
  })

  it("goes back to an older version through a new draft", async () => {
    const { ctx, open, text } = setup()
    await applyDraft(ctx, await open({ "app.json": manifest(), "a.js": "old" }))
    await applyDraft(ctx, await open({ "a.js": "new" }))
    const back = await createDraft(ctx, { key: "depot-notes", version: 1 })
    expect((await text(back.publicId))["a.js"]).toBe("old")
    expect(await applyDraft(ctx, { ...back, revision: 0 })).toEqual({ version: 3 })
    // what is live can be read again as it was reviewed
    const [app] = await listStoreApps(ctx.platform, NOW)
    expect(app?.liveDraft).toBe(back.publicId)
    const { changes } = await reviewDraft(ctx, back.publicId)
    expect(changes).toEqual([{ name: "a.js", before: "new", after: "old" }])
  })

  it.each([
    ["no manifest", { "a.js": "1" }, /not valid JSON/],
    ["an unknown key", { "app.json": manifest({ hosts: [] }) }, /unrecognized/i],
    [
      "a permission over people",
      { "app.json": manifest({ permissions: ["admins:write"] }) },
      /permissions/,
    ],
    [
      "a function without its file",
      { "app.json": manifest({ functions: { run: { file: "x.js" } } }) },
      /no file x\.js/,
    ],
  ])("does not apply an app with %s", async (_name, files, message) => {
    const { ctx, open } = setup()
    await expect(applyDraft(ctx, await open(files))).rejects.toThrow(message)
  })

  it("refuses bad names, too many files and too much text", async () => {
    const { open } = setup()
    await expect(open({ "../x.js": "1" })).rejects.toThrow(/bad file name/)
    await expect(open({ "a.js": "x".repeat(600_000) })).rejects.toThrow(/524288 fit/)
    const many = Object.fromEntries(Array.from({ length: 51 }, (_, i) => [`f${i}.js`, "1"]))
    await expect(open(many)).rejects.toThrow(/at most 50 files/)
  })

  it("keeps trial data apart from live data and drops it when the draft closes", async () => {
    const { ctx, open } = setup()
    const first = await open({ "app.json": manifest({ records: ["note"] }) })
    const draft = await loadDraft(ctx, first.publicId)
    const trial = { ...ctx, appId: draft.app.id, draftId: draft.id }
    const live = { ...trial, draftId: 0 }
    await putRecord(live, { type: "note", key: "a", data: "live" })
    await putRecord(trial, { type: "note", key: "a", data: "trial" })
    expect((await getRecord(trial, "note", "a"))?.data).toBe("trial")
    await applyDraft(ctx, first)
    expect((await getRecord(live, "note", "a"))?.data).toBe("live")
    expect(await getRecord(trial, "note", "a")).toBeNull()

    const second = await createDraft(ctx, { key: "depot-notes" })
    const { id } = await loadDraft(ctx, second.publicId)
    await putRecord({ ...trial, draftId: id }, { type: "note", key: "a", data: 1 })
    await discardDraft(ctx, second.publicId)
    expect(getDb().prepare("SELECT count(*) FROM store_app_records").pluck().get()).toBe(1)
    await expect(discardDraft(ctx, second.publicId)).rejects.toMatchObject({ code: "CONFLICT" })
  })

  const records = async () => {
    const { ctx, open } = setup()
    const { publicId } = await open({ "app.json": manifest() })
    return { ...ctx, appId: (await loadDraft(ctx, publicId)).app.id, draftId: 0 }
  }

  it("gives a free key to one of twenty callers", async () => {
    const s = await records()
    const claim = (data: number, now = NOW) =>
      claimRecord({ ...s, now }, { type: "slot", key: "10:00", data, expiresAt: now + 1000 })
    const all = await Promise.allSettled(Array.from({ length: 20 }, (_, i) => claim(i)))
    expect(all.filter((r) => r.status === "fulfilled")).toHaveLength(1)
    const lost = all.find((r) => r.status === "rejected")
    expect(lost).toMatchObject({ reason: { code: "TAKEN" } })
    // held until its end, then free for one caller again
    expect(await getRecord({ ...s, now: NOW + 1000 }, "slot", "10:00")).toBeNull()
    await claim(99, NOW + 1000)
    expect((await getRecord({ ...s, now: NOW + 1001 }, "slot", "10:00"))?.data).toBe(99)
  })

  it("lets one of two spend the same balance", async () => {
    const s = await records()
    await putRecord(s, { type: "points", key: "cus_1", data: 100 })
    const spend = () => updateRecord(s, { type: "points", key: "cus_1", data: 0, ifVersion: 1 })
    const both = await Promise.allSettled([spend(), spend()])
    expect(both.map((r) => r.status).sort()).toEqual(["fulfilled", "rejected"])
    expect(await getRecord(s, "points", "cus_1")).toMatchObject({ data: 0, version: 2 })
  })

  it("lists by prefix in pages and refuses an oversized record", async () => {
    const s = await records()
    for (const key of ["b1", "a2", "a1", "a3"]) await putRecord(s, { type: "n", key, data: key })
    const keys = async (o: object) => (await listRecords(s, "n", o)).map((r) => r.key)
    expect(await keys({ prefix: "a", limit: 2 })).toEqual(["a1", "a2"])
    expect(await keys({ prefix: "a", after: "a2" })).toEqual(["a3"])
    await expect(
      putRecord(s, { type: "n", key: "x", data: "x".repeat(70_000) }),
    ).rejects.toMatchObject({ code: "INVALID_INPUT" })
  })
})
