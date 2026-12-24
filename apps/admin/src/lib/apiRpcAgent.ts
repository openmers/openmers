import { client, procedure, unwrap } from "./apiRpcShared"

const auth = client.admin.auth
const setup = client.admin.setup
const agent = client.admin.agent
const agentUsage = client.admin.agent.usage
const agentMemory = client.admin.agentMemory
const agents = client.admin.agents

/** One live loop event (`agentEventSchema` in the contract); the stream ends with `done`. */
export type AgentEvent =
  | { type: "text" | "reasoning"; delta: string }
  | { type: "step" }
  | { type: "done"; status: "idle" | "error" | "awaiting_approval" }
  | {
      type: "run_report"
      runId: string
      agentName: string
      status: "done" | "failed"
      summary: string | null
    }

/**
 * Live events of a running session over SSE (`POST /rpc/admin/agent/events`, one JSON event per
 * `data:` line). Errors before the stream starts throw `RpcError` like any other route.
 */
async function* events(sessionId: string, signal?: AbortSignal): AsyncGenerator<AgentEvent> {
  const res = (await agent.events.$post({ json: { sessionId } }, { init: { signal } })) as Response
  if (!res.ok || !res.body) {
    await unwrap(res)
    return
  }
  const reader = res.body.pipeThrough(new TextDecoderStream()).getReader()
  let buffer = ""
  for (;;) {
    const { value, done } = await reader.read()
    if (done) return
    buffer += value
    const frames = buffer.split("\n\n")
    buffer = frames.pop() ?? ""
    for (const frame of frames) {
      for (const line of frame.split("\n")) {
        if (!line.startsWith("data:")) continue
        let event: unknown
        try {
          event = JSON.parse(line.slice(5).trim())
        } catch {
          continue
        }
        yield event as AgentEvent
      }
    }
  }
}

export const agentRpc = {
  auth: {
    login: procedure(["admin", "auth", "login"], auth.login),
    logout: procedure(["admin", "auth", "logout"], auth.logout),
    acceptInvite: procedure(["admin", "auth", "acceptInvite"], auth.acceptInvite),
    changePassword: procedure(["admin", "auth", "changePassword"], auth.changePassword),
    changeEmail: procedure(["admin", "auth", "changeEmail"], auth.changeEmail),
    changeLanguage: procedure(["admin", "auth", "changeLanguage"], auth.changeLanguage),
    requestPasswordReset: procedure(
      ["admin", "auth", "requestPasswordReset"],
      auth.requestPasswordReset,
    ),
    resetPassword: procedure(["admin", "auth", "resetPassword"], auth.resetPassword),
    twoFactorVerify: procedure(["admin", "auth", "twoFactorVerify"], auth.twoFactorVerify),
    twoFactorStatus: procedure(["admin", "auth", "twoFactorStatus"], auth.twoFactorStatus),
    twoFactorStart: procedure(["admin", "auth", "twoFactorStart"], auth.twoFactorStart),
    twoFactorConfirm: procedure(["admin", "auth", "twoFactorConfirm"], auth.twoFactorConfirm),
    twoFactorStop: procedure(["admin", "auth", "twoFactorStop"], auth.twoFactorStop),
    twoFactorCodes: procedure(["admin", "auth", "twoFactorCodes"], auth.twoFactorCodes),
  },
  setup: {
    create: procedure(["admin", "setup", "create"], setup.create),
    taxCountries: procedure(["admin", "setup", "taxCountries"], setup.taxCountries),
  },
  agent: {
    key: () => [["admin", "agent"]],
    status: procedure(["admin", "agent", "status"], agent.status),
    sessions: {
      list: procedure(["admin", "agent", "sessions", "list"], agent.sessions.list),
      create: procedure(["admin", "agent", "sessions", "create"], agent.sessions.create),
      get: procedure(["admin", "agent", "sessions", "get"], agent.sessions.get),
    },
    send: procedure(["admin", "agent", "send"], agent.send),
    events,
    undo: procedure(["admin", "agent", "undo"], agent.undo),
    approve: procedure(["admin", "agent", "approve"], agent.approve),
    usage: {
      get: procedure(["admin", "agent", "usage", "get"], agentUsage.get),
      setLimit: procedure(["admin", "agent", "usage", "setLimit"], agentUsage.setLimit),
    },
    drafts: {
      list: procedure(["admin", "agent", "drafts", "list"], agent.drafts.list),
      publish: procedure(["admin", "agent", "drafts", "publish"], agent.drafts.publish),
      recoverable: procedure(["admin", "agent", "drafts", "recoverable"], agent.drafts.recoverable),
      recover: procedure(["admin", "agent", "drafts", "recover"], agent.drafts.recover),
    },
  },
  agentMemory: {
    key: () => [["admin", "agentMemory"]],
    list: procedure(["admin", "agentMemory", "list"], agentMemory.list),
    create: procedure(["admin", "agentMemory", "create"], agentMemory.create),
    update: procedure(["admin", "agentMemory", "update"], agentMemory.update),
    delete: procedure(["admin", "agentMemory", "delete"], agentMemory.delete),
  },
  agents: {
    key: () => [["admin", "agents"]],
    templates: procedure(["admin", "agents", "templates"], agents.templates),
    list: procedure(["admin", "agents", "list"], agents.list),
    get: procedure(["admin", "agents", "get"], agents.get),
    create: procedure(["admin", "agents", "create"], agents.create),
    update: procedure(["admin", "agents", "update"], agents.update),
    delete: procedure(["admin", "agents", "delete"], agents.delete),
    run: procedure(["admin", "agents", "run"], agents.run),
    runs: {
      list: procedure(["admin", "agents", "runs", "list"], agents.runs.list),
    },
  },
}
