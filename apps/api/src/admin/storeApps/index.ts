import { contract, RpcError } from "@openmers/contract"
import {
  applyDraft,
  createDraft,
  type DraftReview,
  discardDraft,
  draftFromStore,
  draftOfUpdate,
  editDraft,
  listStoreApps,
  listStoreAppVersions,
  loadDraft,
  loadDraftCode,
  loadLiveCode,
  noteGoodRun,
  type Platform,
  readCatalog,
  readFiles,
  rebaseDraft,
  reportSeen,
  reviewDraft,
  rightsFor,
  type StoreAppCode,
  type StoreAppCtx,
  StoreAppError,
  setStoreAppEnabled,
} from "@openmers/core"
import { Hono } from "hono"
import { rpcAdminRoutes } from "../../rpc"
import { fromContract } from "../../rpc/adminRoute"
import type { ApiContext } from "../../rpc/base"
import type { RpcEnv } from "../../rpc/context"
import { purgeShell } from "../../rpc/purgeShell"
import { assertGlobalAppsWrite } from "../apps/globalWrite"
import { checkApp } from "./check"
import { draftProblems, pageOf, uiProblems } from "./compile"
import examples from "./examples.json" with { type: "json" }
import { appGuide } from "./guide"
import { lookAt } from "./look"
import { rehearse } from "./rehearse"
import { runFunction } from "./runFunction"
import { serviceProblems, serviceStates } from "./services"
import { resultView, reviewView } from "./views"

const shape = contract.admin.storeApps
const list = fromContract(shape.list)
const catalog = fromContract(shape.catalog)
const guide = fromContract(shape.guide.get)
const menu = fromContract(shape.menu)
const versions = fromContract(shape.versions)
const check = fromContract(shape.check)
const setEnabled = fromContract(shape.setEnabled)
const create = fromContract(shape.drafts.create)
const fromStore = fromContract(shape.drafts.fromStore)
const update = fromContract(shape.drafts.update)
const review = fromContract(shape.drafts.review)
const getFile = fromContract(shape.drafts.files.get)
const write = fromContract(shape.drafts.files.write)
const tryOut = fromContract(shape.drafts.try)
const rehearsal = fromContract(shape.drafts.rehearse)
const look = fromContract(shape.drafts.look)
const seen = fromContract(shape.drafts.seen)
const rebase = fromContract(shape.drafts.rebase)
const apply = fromContract(shape.drafts.apply)
const discard = fromContract(shape.drafts.discard)
const page = fromContract(shape.page)
const run = fromContract(shape.run)

/** Everything that keeps a draft from going live. */
const problemsOf = async (platform: Pick<Platform, "db">, draft: DraftReview) => [
  ...draftProblems(draft, rpcAdminRoutes),
  ...uiProblems(draft.files),
  ...(await serviceProblems(platform, draft.manifest)),
]

/** Apps work in every channel, so changing them needs `apps:write` in all of them. */
function writeCtx(rpc: ApiContext): StoreAppCtx {
  assertGlobalAppsWrite(rpc)
  return ctxOf(rpc)
}

const ctxOf = ({ ctx }: ApiContext): StoreAppCtx => ({
  platform: ctx.platform,
  now: ctx.now,
  actor: { type: "admin", id: ctx.actor.id },
  requestId: ctx.requestId,
})

/**
 * Code for the person who opens an app. It then works with that person's own permissions, so they need
 * every one the app asks for; drafts are for those who may change apps.
 */
async function openApp(
  rpc: ApiContext,
  target: { key: string } | { draft: string },
): Promise<StoreAppCode> {
  if ("draft" in target) {
    assertGlobalAppsWrite(rpc)
    return loadDraftCode(rpc.platform, target.draft)
  }
  const app = await loadLiveCode(rpc.platform, target.key)
  const missing = rightsFor(app.manifest).filter((p) => !rpc.admin?.permissions.has(p))
  if (missing.length > 0) {
    throw new RpcError("FORBIDDEN", { message: `this app needs ${missing.join(", ")}` })
  }
  return app
}

/** The shop's own small apps (`/rpc/admin/storeApps/*`): drafts, review, versions and the app page. */
export const storeAppsRoutes = new Hono<RpcEnv>()
  .post("/list", list.guard, list.input, async (c) => {
    const { platform } = c.var.rpc
    const items = await listStoreApps(platform, c.var.rpc.now)
    return c.json({ available: platform.codeRunner !== undefined, items }, 200)
  })
  .post("/catalog", catalog.guard, catalog.input, async (c) => {
    const items = (await readCatalog(fetch)).filter(({ withdrawn }) => withdrawn === null)
    return c.json({ items }, 200)
  })
  .post("/guide/get", guide.guard, guide.input, (c) =>
    c.json({ text: appGuide(rpcAdminRoutes) }, 200),
  )
  .post("/menu", menu.guard, menu.input, async (c) => {
    const { platform, admin } = c.var.rpc
    const apps = platform.codeRunner ? await listStoreApps(platform, c.var.rpc.now) : []
    const items = apps
      .filter((app) => app.currentVersion !== null && app.enabled && app.hasPage)
      .filter((app) => app.permissions.every((p) => admin?.permissions.has(p)))
    return c.json(
      {
        items: items.map(({ key, name, icon, currentVersion }) => ({
          key,
          name,
          icon,
          version: currentVersion ?? 0,
        })),
      },
      200,
    )
  })
  .post("/versions", versions.guard, versions.input, async (c) => {
    const rows = await listStoreAppVersions(c.var.rpc.platform, c.req.valid("json").key)
    return c.json({ items: rows.map(({ number, createdAt }) => ({ number, createdAt })) }, 200)
  })
  .post("/check", check.guard, check.input, async (c) => {
    writeCtx(c.var.rpc)
    const app = await loadLiveCode(c.var.rpc.platform, c.req.valid("json").key)
    return c.json({ problems: await checkApp(c.var.rpc, app) }, 200)
  })
  .post("/setEnabled", purgeShell, setEnabled.guard, setEnabled.input, async (c) => {
    await setStoreAppEnabled(writeCtx(c.var.rpc), c.req.valid("json"))
    return c.json({ ok: true as const }, 200)
  })
  .post("/drafts/create", create.guard, create.input, async (c) => {
    const { example, ...input } = c.req.valid("json")
    const files = example && examples[example]
    const { publicId } = await createDraft(writeCtx(c.var.rpc), { ...input, files })
    return c.json({ id: publicId }, 200)
  })
  .post("/drafts/fromStore", fromStore.guard, fromStore.input, async (c) => {
    const { publicId } = await draftFromStore(writeCtx(c.var.rpc), c.req.valid("json"), fetch)
    return c.json({ id: publicId }, 200)
  })
  .post("/drafts/update", update.guard, update.input, async (c) => {
    const draft = await draftOfUpdate(writeCtx(c.var.rpc), c.req.valid("json"), fetch)
    return c.json({ id: draft?.publicId ?? null }, 200)
  })
  .post("/drafts/review", review.guard, review.input, async (c) => {
    const { platform, ctx } = c.var.rpc
    const currency = ctx.channel.defaultCurrency
    const draft = await reviewDraft(ctxOf(c.var.rpc), c.req.valid("json").id)
    const services = await serviceStates(platform, draft.manifest?.services ?? [])
    return c.json(reviewView(draft, await problemsOf(platform, draft), services, currency), 200)
  })
  .post("/drafts/files/get", getFile.guard, getFile.input, async (c) => {
    const { id, name } = c.req.valid("json")
    const { files } = await loadDraft(ctxOf(c.var.rpc), id)
    const hash = Object.hasOwn(files, name) ? files[name] : undefined
    if (!hash) throw new StoreAppError("NOT_FOUND", `no file ${name}`)
    const texts = await readFiles(c.var.rpc.platform, { [name]: hash })
    return c.json({ name, text: texts[name] ?? "" }, 200)
  })
  .post("/drafts/files/write", write.guard, write.input, async (c) => {
    const { id, files } = c.req.valid("json")
    const ctx = writeCtx(c.var.rpc)
    const changes = Object.fromEntries(files.map(({ name, text }) => [name, text]))
    const { revision } = await editDraft(ctx, { publicId: id, files: changes })
    return c.json(
      { revision, problems: await problemsOf(ctx.platform, await reviewDraft(ctx, id)) },
      200,
    )
  })
  .post("/drafts/try", tryOut.guard, tryOut.input, async (c) => {
    const { id, run: name, input, customer } = c.req.valid("json")
    const app = await openApp(c.var.rpc, { draft: id })
    const call = { name, input, customer: customer ? { id: customer } : null }
    return c.json(resultView(await runFunction(c.var.rpc, app, call)), 200)
  })
  .post("/drafts/rehearse", rehearsal.guard, rehearsal.input, async (c) => {
    const { id, steps } = c.req.valid("json")
    const app = await openApp(c.var.rpc, { draft: id })
    return c.json(await rehearse(c.var.rpc, app, steps), 200)
  })
  .post("/drafts/look", look.guard, look.input, async (c) => {
    assertGlobalAppsWrite(c.var.rpc)
    return c.json(await lookAt(c.var.rpc.platform, c.req.valid("json").id), 200)
  })
  .post("/drafts/seen", seen.guard, seen.input, async (c) => {
    const { id, ...report } = c.req.valid("json")
    await reportSeen(writeCtx(c.var.rpc), id, report)
    return c.json({ ok: true as const }, 200)
  })
  .post("/drafts/rebase", rebase.guard, rebase.input, async (c) =>
    c.json(await rebaseDraft(writeCtx(c.var.rpc), c.req.valid("json").id), 200),
  )
  .post("/drafts/apply", purgeShell, apply.guard, apply.input, async (c) => {
    const { id, revision, passOnFailure } = c.req.valid("json")
    const ctx = writeCtx(c.var.rpc)
    const reviewed = await reviewDraft(ctx, id)
    const [problem] = await problemsOf(ctx.platform, reviewed)
    if (problem) throw new StoreAppError("INVALID_INPUT", problem)
    // nobody hands an app a right they do not have themselves
    assertGlobalAppsWrite(c.var.rpc, reviewed.manifest ? rightsFor(reviewed.manifest) : [])
    return c.json(await applyDraft(ctx, { publicId: id, revision, passOnFailure }), 200)
  })
  .post("/drafts/discard", discard.guard, discard.input, async (c) => {
    await discardDraft(writeCtx(c.var.rpc), c.req.valid("json").id)
    return c.json({ ok: true as const }, 200)
  })
  .post("/page", page.guard, page.input, async (c) => {
    const { target, view } = c.req.valid("json")
    const opened = pageOf(await openApp(c.var.rpc, target), view)
    if (!opened) throw new StoreAppError("NOT_FOUND", "this app has no page")
    return c.json(opened, 200)
  })
  .post("/run", run.guard, run.input, async (c) => {
    const { target, run: name, input } = c.req.valid("json")
    const app = await openApp(c.var.rpc, target)
    const result = await runFunction(c.var.rpc, app, { name, input })
    // the person at the page sees a failure; only the use is worth noting
    if (result.ok && "key" in target) {
      const { platform, now } = c.var.rpc
      await noteGoodRun(platform, { key: target.key, kind: "run" }, now)
    }
    return c.json(resultView(result), 200)
  })
