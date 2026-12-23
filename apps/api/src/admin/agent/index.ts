import { contract, RpcError } from "@openmers/contract"
import {
  appendAgentMessage,
  appendAgentNote,
  createAgentSession,
  getAgentUsageSummary,
  listAgentMessages,
  listAgentSessions,
  listAgentToolCalls,
  lockAgentSession,
  NEW_SESSION_TITLE,
  setAgentDailyTokenLimit,
  setAgentSessionModel,
  titleAgentSession,
} from "@openmers/core"
import { Hono } from "hono"
import { appendAttachmentBlock } from "../../features/agent/attachment"
import {
  appendElementMarker,
  appendPageMarker,
  lastPageMarker,
  sanitizePagePath,
} from "../../features/agent/pageContext"
import {
  runtimeDefaultModel,
  runtimeModels,
  sessionView,
  transcriptView,
} from "../../features/agent/runtime"
import { undoCheckpoint, undoLine } from "../../features/agent/undo"
import { fromContract, guardOf } from "../../rpc/adminRoute"
import type { RpcEnv } from "../../rpc/context"
import { auditActorOf } from "../auditActor"
import { approve } from "./approve"
import { listDrafts, listRecoverableDrafts, publishDrafts, recoverDraft } from "./drafts"
import { streamEvents } from "./events"
import { subjectOf } from "./subject"
import { adminId, invokerFor, ownSession, sessionToolList, startLoop } from "./support"

const agent = contract.admin.agent
const status = guardOf(agent.status)
const list = guardOf(agent.sessions.list)
const create = fromContract(agent.sessions.create)
const get = fromContract(agent.sessions.get)
const send = fromContract(agent.send)
const events = fromContract(agent.events)
const undo = fromContract(agent.undo)
const approveRoute = fromContract(agent.approve)
const usageGet = guardOf(agent.usage.get)
const usageSetLimit = fromContract(agent.usage.setLimit)
const draftsList = guardOf(agent.drafts.list)
const draftsPublish = fromContract(agent.drafts.publish)
const draftsRecoverable = guardOf(agent.drafts.recoverable)
const draftsRecover = fromContract(agent.drafts.recover)

/**
 * Agent chat (`/rpc/admin/agent/*`): the loop runs on the server; the browser starts it with `send`,
 * follows it through `events` (SSE) and reloads persisted state with `sessions/get` on reconnect.
 */
export const agentRoutes = new Hono<RpcEnv>()
  .post("/status", status, (c) => {
    const runtime = c.var.rpc.agent
    const body: { configured: boolean; models: string[]; defaultModel?: string } = runtime
      ? {
          configured: true,
          models: runtimeModels(runtime),
          defaultModel: runtimeDefaultModel(runtime),
        }
      : { configured: false, models: [] }
    return c.json(body, 200)
  })
  .post("/sessions/list", list, async (c) => {
    const rows = await listAgentSessions(c.var.rpc.platform, {
      adminUserId: adminId(c.var.rpc),
      channelId: c.var.rpc.ctx.channel.id,
      limit: 50,
    })
    return c.json({ items: rows.map(sessionView) }, 200)
  })
  .post("/sessions/create", create.guard, create.input, async (c) => {
    const context = c.var.rpc
    const input = c.req.valid("json")
    const runtime = context.agent
    if (input.model && runtime && !runtimeModels(runtime).includes(input.model)) {
      throw new RpcError("INVALID_INPUT", { message: "unknown model" })
    }
    const id = await createAgentSession(
      context.platform,
      {
        adminUserId: adminId(context),
        channelId: context.ctx.channel.id,
        title: input.title ?? NEW_SESSION_TITLE,
        model: runtime ? (input.model ?? runtimeDefaultModel(runtime)) : null,
      },
      Date.now(),
    )
    return c.json({ id }, 200)
  })
  .post("/sessions/get", get.guard, get.input, async (c) => {
    const context = c.var.rpc
    const session = await ownSession(context, c.req.valid("json").id)
    const [messages, calls] = await Promise.all([
      listAgentMessages(context.platform, session.id),
      listAgentToolCalls(context.platform, session.id),
    ])
    const view = transcriptView(messages, calls)
    const toolCalls = await Promise.all(
      view.toolCalls.map(async (call) =>
        call.status === "pending_approval"
          ? { ...call, ...(await subjectOf(context, call)) }
          : call,
      ),
    )
    return c.json({ session: sessionView(session), ...view, toolCalls }, 200)
  })
  .post("/send", send.guard, send.input, async (c) => {
    const context = c.var.rpc
    const input = c.req.valid("json")
    const runtime = context.agent
    if (!runtime) throw new RpcError("CONFLICT", { message: "agent is not configured" })
    if (input.model && !runtimeModels(runtime).includes(input.model)) {
      throw new RpcError("INVALID_INPUT", { message: "unknown model" })
    }
    const session = await ownSession(context, input.sessionId)
    const usage = await getAgentUsageSummary(context.platform, context.ctx.channel.id, Date.now())
    if (usage.limit > 0 && usage.used >= usage.limit) {
      throw new RpcError("TOO_MANY", { message: "Daily AI limit reached" })
    }
    // A user message between a tool call and its result would break the provider history.
    if (session.status === "awaiting_approval") {
      throw new RpcError("CONFLICT", { message: "approve or reject the pending action first" })
    }
    const tools = await sessionToolList(context, session.id)
    const held = { sessionId: session.id, token: crypto.randomUUID() }
    if (
      !(await lockAgentSession(context.platform, { id: session.id, token: held.token }, Date.now()))
    ) {
      throw new RpcError("CONFLICT", { message: "the agent is already working in this session" })
    }
    if (input.model && input.model !== session.model) {
      await setAgentSessionModel(
        context.platform,
        { id: session.id, model: input.model },
        Date.now(),
      )
    }
    await titleAgentSession(context.platform, session, input.text)
    let text = input.text
    if (input.attachment) text = appendAttachmentBlock(text, input.attachment)
    if (input.element) text = appendElementMarker(text, input.element)
    if (input.page) {
      const messages = await listAgentMessages(context.platform, session.id)
      const lastUser = [...messages]
        .reverse()
        .find((m) => (m.content as { role?: string }).role === "user")
      const previous = lastUser
        ? lastPageMarker((lastUser.content as { content?: unknown }).content)
        : null
      const path = sanitizePagePath(input.page.path)
      if (previous !== path) text = appendPageMarker(text, path)
    }
    const content = { role: "user", content: text }
    await appendAgentMessage(context.platform, held, { role: "user", content }, Date.now())
    startLoop(context, held, runtime, tools)
    return c.json({ ok: true as const }, 200)
  })
  .post("/events", events.guard, events.input, async (c) => {
    const session = await ownSession(c.var.rpc, c.req.valid("json").sessionId)
    return streamEvents(c, session)
  })
  .post("/undo", undo.guard, undo.input, async (c) => {
    const context = c.var.rpc
    const input = c.req.valid("json")
    const session = await ownSession(context, input.sessionId)
    if (session.status === "running") {
      throw new RpcError("CONFLICT", { message: "the agent is working in this session" })
    }
    // A note between a parked tool call and its result would break the provider history.
    if (session.status === "awaiting_approval") {
      throw new RpcError("CONFLICT", { message: "approve or reject the pending action first" })
    }
    const now = Date.now()
    const result = await undoCheckpoint(
      context.platform,
      invokerFor(context),
      { sessionId: session.id, messageSeq: input.messageSeq },
      now,
    )
    if (result.undone + result.skipped.length > 0) {
      await appendAgentNote(
        context.platform,
        session.id,
        { content: { role: "assistant", content: undoLine(result) } },
        now,
      )
    }
    return c.json(result, 200)
  })
  .post("/approve", approveRoute.guard, approveRoute.input, async (c) =>
    c.json(await approve(c.var.rpc, c.req.valid("json")), 200),
  )
  .post("/usage/get", usageGet, async (c) => {
    const rpc = c.var.rpc
    return c.json(await getAgentUsageSummary(rpc.platform, rpc.ctx.channel.id, Date.now()), 200)
  })
  .post("/usage/setLimit", usageSetLimit.guard, usageSetLimit.input, async (c) => {
    const rpc = c.var.rpc
    const now = Date.now()
    const { limit } = c.req.valid("json")
    const usage = await setAgentDailyTokenLimit(
      rpc.platform,
      rpc.ctx.channel.id,
      limit,
      now,
      auditActorOf(rpc.ctx.actor),
    )
    return c.json(usage, 200)
  })
  .post("/drafts/list", draftsList, async (c) => c.json(await listDrafts(c.var.rpc), 200))
  .post("/drafts/publish", draftsPublish.guard, draftsPublish.input, async (c) =>
    c.json(await publishDrafts(c.var.rpc, c.req.valid("json")), 200),
  )
  .post("/drafts/recoverable", draftsRecoverable, async (c) =>
    c.json(await listRecoverableDrafts(c.var.rpc), 200),
  )
  .post("/drafts/recover", draftsRecover.guard, draftsRecover.input, async (c) =>
    c.json(await recoverDraft(c.var.rpc, c.req.valid("json")), 200),
  )
