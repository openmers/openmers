import { describeOnTargets } from "@openmers/test-utils"
import { describe, expect, it } from "vitest"
import { sqlitePlatform } from "../__testing__/sqlitePlatform"
import { applyDraft } from "./applyDraft"
import { createDraft, discardDraft, loadDraft } from "./drafts"
import { readFiles } from "./files"
import { draftFromGithub, draftOfUpdate } from "./fromGithub"
import { keyOf, readAddress, readGithubApp } from "./github"
import { listStoreApps } from "./overview"

const NOW = 1_700_000_000_000

const entry = (path: string, text: string, type = "0") => {
  const body = Buffer.from(text)
  const head = Buffer.alloc(512)
  head.write(path, 0, 100)
  head.write(body.length.toString(8).padStart(11, "0"), 124)
  head.write(type, 156)
  return Buffer.concat([head, body, Buffer.alloc((512 - (body.length % 512)) % 512)])
}
const pax = (key: string, value: string) => `${value.length + key.length + 5} ${key}=${value}\n`

/** GitHub with one repository; `asked` holds the addresses it was asked for. */
function github() {
  const asked: string[] = []
  const repo = { commit: "a1", files: {} as Record<string, string>, status: 200 }
  const load = (async (url: string) => {
    asked.push(url)
    if (repo.status !== 200) return new Response("no", { status: repo.status })
    const long = `x/${"deep/".repeat(30)}part.js`
    const parts = [
      entry("pax_global_header", pax("comment", repo.commit), "g"),
      entry("x/", "", "5"),
      ...Object.entries(repo.files).map(([name, text]) => entry(`x/${name}`, text)),
      entry("x/link.js", "", "2"),
      entry("x/header", pax("path", long), "x"),
      entry(long.slice(0, 100), "long"),
      Buffer.alloc(1024),
    ]
    const tar = new Blob([Buffer.concat(parts)]).stream()
    return new Response(tar.pipeThrough(new CompressionStream("gzip")))
  }) as unknown as typeof fetch
  return { asked, repo, load }
}
const MANIFEST = JSON.stringify({ name: "Depot" })

describe("an app's place on GitHub", () => {
  it.each([
    ["acme/depot", "acme/depot", null, "", "depot"],
    ["https://github.com/acme/Depot_App.git", "acme/Depot_App", null, "", "depot-app"],
    ["github.com/acme/apps/tree/v1.2/shop/depot/", "acme/apps", "v1.2", "shop/depot", "depot"],
    ["https://github.com/acme/depot/tree/main?tab=readme", "acme/depot", "main", "", "depot"],
  ])("reads %s", (address, repo, ref, folder, key) => {
    expect(readAddress(address)).toEqual({ repo, ref, folder })
    expect(keyOf({ repo, ref, folder })).toBe(key)
  })

  it.each([
    "https://gitlab.com/acme/depot",
    "https://github.com.evil.test/acme/depot",
    "https://github.com/acme",
    "acme/..",
    "acme/depot/tree/main/../x",
    "acme/depot/tree/%2e%2e",
    "%",
  ])("refuses %s", (address) => {
    expect(() => readAddress(address)).toThrow("not a GitHub address")
  })

  it("takes only the app's own files, and asks no other host", async () => {
    const { repo, load, asked } = github()
    repo.files = {
      "README.md": "hi",
      "package.json": "{}",
      "depot/app.json": MANIFEST,
      "depot/parts/a.js": "é",
      "depot/a.test.js": "t",
      "depot-2/b.js": "b",
    }
    const { source, files } = await readGithubApp(readAddress("acme/apps/tree/main/depot"), load)
    expect(files).toEqual({ "app.json": MANIFEST, "parts/a.js": "é" })
    expect(source.commit).toBe("a1")
    expect(asked).toEqual(["https://codeload.github.com/acme/apps/tar.gz/main"])
    await expect(readGithubApp(readAddress("acme/apps"), load)).rejects.toThrow(/has one: depot$/)
  })

  it("reads long names, and says what is wrong with a repository", async () => {
    const { repo, load } = github()
    const read = () => readGithubApp(readAddress("acme/depot"), load)
    await expect(read()).rejects.toThrow("not an app for Openmers")
    repo.files = { "app.json": MANIFEST }
    expect(Object.keys((await read()).files)).toContain(`${"deep/".repeat(30)}part.js`)
    repo.files = { "app.json": MANIFEST, "big.js": "x".repeat(600_000) }
    await expect(read()).rejects.toMatchObject({ code: "INVALID_INPUT" })
    repo.status = 404
    await expect(read()).rejects.toMatchObject({ code: "NOT_FOUND" })
    repo.status = 429
    await expect(read()).rejects.toMatchObject({ code: "UNREACHABLE" })
    const cut = (async () => new Response("not gzip")) as unknown as typeof fetch
    await expect(readGithubApp(readAddress("a/b"), cut)).rejects.toMatchObject({
      code: "UNREACHABLE",
    })
  })
})

describeOnTargets("apps from GitHub", (getDb) => {
  const setup = () => {
    const platform = sqlitePlatform(getDb())
    const ctx = { platform, now: NOW, actor: { type: "system" as const } }
    const hub = github()
    const place = "acme/apps/tree/main/depot"
    const put = (commit: string, text: string) => {
      hub.repo.commit = commit
      hub.repo.files = { "depot/app.json": MANIFEST, "depot/a.js": text }
    }
    put("a1", "1")
    const install = (key?: string) => draftFromGithub(ctx, { address: place, key }, hub.load)
    const apply = async (publicId: string, now = NOW) =>
      applyDraft({ ...ctx, now }, { publicId, revision: (await loadDraft(ctx, publicId)).revision })
    const look = (unattended?: boolean) =>
      draftOfUpdate(ctx, { key: "depot", unattended }, hub.load)
    const text = async (publicId: string) =>
      (await readFiles(platform, (await loadDraft(ctx, publicId)).files))["a.js"]
    const app = async () => (await listStoreApps(platform, NOW))[0]
    return { ctx, put, install, apply, look, text, app }
  }

  it("installs, offers what is new once, and forgets the older offer", async () => {
    const { put, install, apply, look, text, app } = setup()
    await apply((await install()).publicId)
    expect((await app())?.source).toMatchObject({ repo: "acme/apps", commit: "a1" })
    expect(await look()).toBeNull()
    put("a2", "1")
    expect(await look()).toBeNull()

    put("a3", "2")
    const first = await look(true)
    expect(await look(true)).toEqual(first)
    put("a4", "3")
    const second = await look(true)
    expect((await app())?.drafts.map(({ id }) => id)).toEqual([second?.publicId])
    expect(await text(second?.publicId ?? "")).toBe("3")
    expect((await app())?.currentVersion).toBe(1)

    await apply(second?.publicId ?? "", NOW + 1)
    put("a5", "1")
    expect(await look(true)).not.toBeNull()
  })

  it("does not offer a discarded commit again by itself, only when asked", async () => {
    const { ctx, put, install, apply, look } = setup()
    await apply((await install()).publicId)
    put("a2", "2")
    await discardDraft(ctx, (await look(true))?.publicId ?? "")
    expect(await look(true)).toBeNull()
    expect(await look()).not.toBeNull()
  })

  it("replaces an app of the shop only when its key is given, and stops at a version of its own", async () => {
    const { ctx, install, apply, look, app } = setup()
    const files = { "app.json": MANIFEST, "old.js": "1" }
    await apply((await createDraft(ctx, { key: "depot", files })).publicId)
    await expect(install()).rejects.toMatchObject({ code: "TAKEN" })
    await expect(look()).rejects.toMatchObject({ code: "INVALID_INPUT" })
    expect(await look(true)).toBeNull()
    const { publicId } = await install("depot")
    expect(Object.keys((await loadDraft(ctx, publicId)).files)).toEqual(["app.json", "a.js"])
    await apply(publicId, NOW + 1)
    expect((await app())?.source).not.toBeNull()
    await apply((await createDraft(ctx, { key: "depot", version: 1 })).publicId, NOW + 2)
    expect((await app())?.source).toBeNull()
  })
})
