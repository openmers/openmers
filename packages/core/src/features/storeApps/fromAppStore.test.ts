import { filesDigest, isNewer } from "@openmers/contract/appCatalog"
import { describeOnTargets } from "@openmers/test-utils"
import { expect, it } from "vitest"
import { sqlitePlatform } from "../__testing__/sqlitePlatform"
import { applyDraft } from "./applyDraft"
import { createDraft, discardDraft, loadDraft } from "./drafts"
import { readFiles } from "./files"
import { draftFromStore, draftOfUpdate, withdrawnReason } from "./fromAppStore"
import { listStoreApps } from "./overview"

const NOW = 1_700_000_000_000
const MANIFEST = JSON.stringify({ name: "Depot" })

it("compares versions by number", () => {
  expect(isNewer("1.10.0", "1.9.9")).toBe(true)
  expect(isNewer("1.9.9", "1.10.0")).toBe(false)
  expect(isNewer("1.0.0", "1.0.0")).toBe(false)
})

/** The app store with one app; `sends` is what it answers for the files, when not the approved ones. */
function store() {
  const state = {
    version: "1.0.0",
    text: "1",
    withdrawn: null as string | null,
    sends: null as string | null,
    down: false,
    asked: [] as string[],
  }
  const load = (async (url: string) => {
    state.asked.push(url)
    if (state.down) return new Response("no", { status: 503 })
    const files = { "app.json": MANIFEST, "a.js": state.text }
    if (url.includes("/files/")) {
      return Response.json({ files: state.sends ? { ...files, "a.js": state.sends } : files })
    }
    const app = {
      key: "depot",
      name: "Depot",
      icon: { glyph: "package", color: "orange" },
      publisher: "acme",
      source: "https://github.com/acme/depot",
      license: "MIT",
      version: state.version,
      about: { en: "Keeps notes about orders in the depot." },
      permissions: [],
      services: [],
      withdrawn: state.withdrawn,
      digest: await filesDigest(files),
    }
    return Response.json({ apps: [app] })
  }) as unknown as typeof fetch
  return { state, load }
}

describeOnTargets("apps from the app store", (getDb) => {
  const setup = () => {
    const platform = sqlitePlatform(getDb())
    const ctx = { platform, now: NOW, actor: { type: "system" as const } }
    const { state, load } = store()
    const add = () => draftFromStore(ctx, { app: "depot" }, load)
    const apply = async (publicId: string, now = NOW) =>
      applyDraft({ ...ctx, now }, { publicId, revision: (await loadDraft(ctx, publicId)).revision })
    const look = (unattended?: boolean, key = "depot") =>
      draftOfUpdate(ctx, { key, unattended }, load)
    const text = async (publicId = "") =>
      (await readFiles(platform, (await loadDraft(ctx, publicId)).files))["a.js"]
    const apps = () => listStoreApps(platform, NOW)
    return { ctx, platform, state, load, add, apply, look, text, apps }
  }

  it("adds an app, offers a new version once, and forgets the older offer", async () => {
    const { state, add, apply, look, text, apps } = setup()
    const first = await add()
    expect(await add()).toEqual(first)
    await apply(first.publicId)
    expect((await apps())[0]?.source).toMatchObject({ app: "depot", version: "1.0.0" })
    expect(await look()).toBeNull()

    Object.assign(state, { version: "1.1.0", text: "2" })
    const second = await look(true)
    expect(await look(true)).toEqual(second)
    Object.assign(state, { version: "1.2.0", text: "3" })
    const third = await look(true)
    expect((await apps())[0]?.drafts.map(({ id }) => id)).toEqual([third?.publicId])
    expect(await text(third?.publicId)).toBe("3")
    expect((await apps())[0]?.currentVersion).toBe(1)
    expect(state.asked.every((url) => url.startsWith("https://apps.openmers.com/"))).toBe(true)
  })

  it("does not offer a discarded version again by itself, only when asked", async () => {
    const { ctx, state, add, apply, look } = setup()
    await apply((await add()).publicId)
    Object.assign(state, { version: "1.1.0", text: "2" })
    await discardDraft(ctx, (await look(true))?.publicId ?? "")
    expect(await look(true)).toBeNull()
    expect(await look()).not.toBeNull()
  })

  it("refuses files that are not the approved ones, and an answer it cannot read", async () => {
    const { state, add, apps } = setup()
    state.sends = "evil"
    await expect(add()).rejects.toMatchObject({ code: "UNREACHABLE" })
    state.down = true
    await expect(add()).rejects.toMatchObject({ code: "UNREACHABLE" })
    expect(await apps()).toEqual([])
  })

  it("leaves an app of the shop's own alone, and stops at a version of its own", async () => {
    const { ctx, add, apply, look, apps } = setup()
    const files = { "app.json": MANIFEST, "old.js": "1" }
    await apply((await createDraft(ctx, { key: "depot", files })).publicId)
    await expect(look()).rejects.toMatchObject({ code: "INVALID_INPUT" })
    expect(await look(true)).toBeNull()
    await apply((await add()).publicId)
    expect((await apps()).map(({ key }) => key)).toEqual(["depot", "depot-2"])
    expect(await look(undefined, "depot-2")).toBeNull()
    await apply((await createDraft(ctx, { key: "depot-2" })).publicId, NOW + 1)
    expect((await apps())[1]?.source).toBeNull()
  })

  it("uses the same key again after a first draft was discarded", async () => {
    const { ctx, add, apps } = setup()
    await discardDraft(ctx, (await add()).publicId)
    await add()
    expect((await apps()).map(({ key }) => key)).toEqual(["depot"])
  })

  it("does not add a withdrawn app, and warns the shops that have it", async () => {
    const { platform, state, load, add, apply, look } = setup()
    await apply((await add()).publicId)
    const reason = () => withdrawnReason(platform, "depot", load)
    expect(await reason()).toBeNull()
    state.withdrawn = "It sent orders elsewhere."
    expect(await reason()).toContain("It sent orders elsewhere.")
    await expect(add()).rejects.toThrow("taken out of the app store")
    await expect(look()).rejects.toThrow("taken out of the app store")
    expect(await look(true)).toBeNull()
    state.down = true
    expect(await reason()).toBeNull()
  })
})
