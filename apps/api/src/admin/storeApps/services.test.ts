import { applyDraft, createDraft, editDraft, loadDraftCode, loadLiveCode } from "@openmers/core"
import { afterEach, expect, it, vi } from "vitest"
import { closeAll, harness, NOW } from "../agent/__testing__/harness"
import { appFetch } from "./services"

afterEach(closeAll)
const HEADERS = { "x-key": "{{PTT_KEY}}" }

async function setup() {
  const h = await harness()
  const fetch = vi.fn(async () => ({ status: 200, headers: new Headers(), text: "ok", cut: false }))
  const outside = { fetch, resolve: async () => ["93.184.216.34"] }
  Object.assign(h.platform, { outside })
  const ctx = { platform: h.platform, now: NOW, actor: { type: "admin" as const, id: 1 } }
  const { publicId } = await createDraft(ctx, { key: "tracking" })
  const services = [{ host: "api.ptt.test", key: "PTT_KEY" }, { host: "open.test" }]
  const { revision } = await editDraft(ctx, {
    publicId,
    files: { "app.json": JSON.stringify({ name: "Tracking", services }) },
  })
  const saveKey = () =>
    h.call("serviceKeys/save", { name: "PTT_KEY", hosts: ["*.ptt.test"], value: "ptt-secret-1" })
  const draft = async (request: object) =>
    appFetch(h.platform, await loadDraftCode(h.platform, publicId), request)
  const live = async (request: object) =>
    appFetch(h.platform, await loadLiveCode(h.platform, "tracking"), request)
  const apply = () => applyDraft(ctx, { publicId, revision })
  const review = async () => (await h.call("storeApps/drafts/review", { id: publicId })).body
  return { h, fetch, saveKey, draft, live, apply, review, publicId, revision }
}

it("does not go live before its key is saved", async () => {
  const t = await setup()
  const apply = { id: t.publicId, revision: t.revision }
  expect((await t.review()).problems).toEqual([expect.stringContaining("PTT_KEY is not saved")])
  expect((await t.h.call("storeApps/drafts/apply", apply)).status).toBe(400)
  await t.saveKey()
  expect(await t.review()).toMatchObject({ problems: [], services: [{ ready: true }, {}] })
  expect((await t.h.call("storeApps/drafts/apply", apply)).status).toBe(200)
})

it("lets a draft only read, and only where a saved key may go", async () => {
  const t = await setup()
  const url = "https://api.ptt.test/v1"
  await expect(t.draft({ url })).rejects.toThrow(/new to this shop/)
  await t.saveKey()
  expect((await t.draft({ url, headers: HEADERS })).text).toBe("ok")
  await expect(t.draft({ url, method: "POST" })).rejects.toThrow(/only read/)
  await expect(t.draft({ url: "https://open.test/?d=1" })).rejects.toThrow(/new to this shop/)
  expect(t.fetch).toHaveBeenCalledTimes(1)
})

it("keeps a live app to the hosts and keys of its manifest", async () => {
  const t = await setup()
  await t.saveKey()
  await t.apply()
  const post = { method: "POST", url: "https://api.ptt.test/v1", headers: HEADERS, body: { a: 1 } }
  expect((await t.live(post)).status).toBe(200)
  await expect(t.live({ url: "https://www.ptt.test/" })).rejects.toThrow(/lists no service/)
  await expect(t.live({ url: "https://open.test/", headers: HEADERS })).rejects.toThrow(
    /does not list the key PTT_KEY for open\.test/,
  )
  expect(t.fetch).toHaveBeenCalledTimes(1)
})
