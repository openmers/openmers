import { contract } from "@openmers/contract"
import {
  cleanHosts,
  hostAllowed,
  listServiceKeys,
  type OutsideAnswer,
  pageText,
  removeServiceKey,
  requestOutside,
  ServiceError,
  saveServiceKey,
} from "@openmers/core"
import { Hono } from "hono"
import { fromContract } from "../../rpc/adminRoute"
import type { ApiContext } from "../../rpc/base"
import type { RpcEnv } from "../../rpc/context"
import { assertGlobalAppsWrite } from "../apps/globalWrite"
import { auditActorOf } from "../auditActor"
import { assertKeySendsNoMail } from "../notifications/service"

const list = fromContract(contract.admin.serviceKeys.list)
const request = fromContract(contract.admin.serviceKeys.request)
const save = fromContract(contract.admin.serviceKeys.save)
const remove = fromContract(contract.admin.serviceKeys.remove)
const get = fromContract(contract.admin.web.get)
const send = fromContract(contract.admin.web.send)

/** One answer to the model at a time; a long document is read in pages. */
const PAGE_CHARS = 30_000

/** Keys serve every channel. */
function writeCtx(rpc: ApiContext) {
  assertGlobalAppsWrite(rpc)
  return { platform: rpc.platform, now: rpc.now, actor: auditActorOf(rpc.ctx.actor) }
}

function answerView({ text, cut: _cut, ...answer }: OutsideAnswer, offset = 0) {
  const all = answer.contentType.includes("text/html") ? pageText(text) : text
  const end = offset + PAGE_CHARS
  return { ...answer, text: all.slice(offset, end), nextOffset: end < all.length ? end : null }
}

/** Saved keys of outside services (`/rpc/admin/serviceKeys/*`); values are write-only. */
export const serviceKeysRoutes = new Hono<RpcEnv>()
  .post("/list", list.guard, list.input, async (c) =>
    c.json({ items: await listServiceKeys(writeCtx(c.var.rpc).platform) }, 200),
  )
  // The admin saves the key in the chat's form first and then lets the call go on, so here it is there.
  .post("/request", request.guard, request.input, async (c) => {
    const { name, hosts } = c.req.valid("json")
    const { platform } = writeCtx(c.var.rpc)
    const key = (await listServiceKeys(platform)).find((entry) => entry.name === name)
    const covers = cleanHosts(hosts).every(
      (host) => key?.hosts.includes(host) || hostAllowed(host, key?.hosts ?? []),
    )
    if (!key || !covers) throw new ServiceError("NOT_FOUND", "the admin did not save this key")
    return c.json(key, 200)
  })
  .post("/save", save.guard, save.input, async (c) =>
    c.json(await saveServiceKey(writeCtx(c.var.rpc), c.req.valid("json")), 200),
  )
  .post("/remove", remove.guard, remove.input, async (c) => {
    const ctx = writeCtx(c.var.rpc)
    const { name } = c.req.valid("json")
    await assertKeySendsNoMail(ctx.platform, name)
    await removeServiceKey(ctx, name)
    return c.json({ ok: true as const }, 200)
  })

/** Requests to outside services (`/rpc/admin/web/*`). */
export const webRoutes = new Hono<RpcEnv>()
  .post("/get", get.guard, get.input, async (c) => {
    const { url, headers, offset } = c.req.valid("json")
    const { platform } = writeCtx(c.var.rpc)
    const answer = await requestOutside(platform, { method: "GET", url, headers })
    return c.json(answerView(answer, offset), 200)
  })
  .post("/send", send.guard, send.input, async (c) => {
    const { platform } = writeCtx(c.var.rpc)
    return c.json(answerView(await requestOutside(platform, c.req.valid("json"))), 200)
  })
