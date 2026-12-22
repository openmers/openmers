// NetGSM SMS provider (SMS API v3): plain `fetch`, so it runs on Node and on Workers alike.

import type { SmsMessage, SmsModule, SmsProvider, SmsSendResult } from "@openmers/core"

const DEFAULT_BASE_URL = "https://ext-api.netgsm.com.tr"
const TIMEOUT_MS = 10_000

export type NetgsmOptions = {
  apiKey: string
  /** The sandbox (`https://ext-sandbox.netgsm.com.tr`) or a test double; defaults to the real API. */
  baseUrl?: string
  fetch?: typeof fetch
}

type Reply = Record<string, unknown>

/**
 * Access tokens by API key; they last a day and the provider allows 60 new ones a minute.
 * shortcut: a new token ends the previous one, so two processes sending at once may each ask again
 * after a 401; share the token in the database if a shop sends that much.
 */
const tokens = new Map<string, string>()

export function createNetgsmSmsProvider(options: NetgsmOptions): SmsProvider {
  const { apiKey, baseUrl = DEFAULT_BASE_URL } = options
  const doFetch = options.fetch ?? ((input, init) => fetch(input, init))

  async function post(path: string, body: unknown, token?: string) {
    const response = await doFetch(`${baseUrl}${path}`, {
      method: "POST",
      headers: {
        "content-type": "application/json",
        ...(token ? { authorization: `Bearer ${token}` } : {}),
      },
      body: JSON.stringify(body),
      signal: AbortSignal.timeout(TIMEOUT_MS),
    })
    const reply = ((await response.json().catch(() => null)) ?? {}) as Reply
    return { status: response.status, reply }
  }

  const failure = (step: string, { status, reply }: Awaited<ReturnType<typeof post>>) => {
    const reason = `${status} ${String(reply.code ?? "")} ${String(reply.message ?? "")}`
    return new Error(
      `netgsm ${step} failed: ${reason.split(apiKey).join("[redacted]").slice(0, 300)}`,
    )
  }

  async function newToken(): Promise<string> {
    const answer = await post("/auth/v3/token/refresh", { refresh_token: apiKey })
    const token = answer.reply.access_token
    if (answer.status !== 200 || typeof token !== "string") throw failure("sign-in", answer)
    tokens.set(apiKey, token)
    return token
  }

  return {
    async send(message: SmsMessage): Promise<SmsSendResult> {
      const body = {
        sender: message.from,
        messages: [{ text: message.text, recipient: message.to }],
        // The plain alphabet turns "ş" into "s"; the Turkish one keeps it but fits fewer letters.
        encoding: /[çğıöşüÇĞİÖŞÜ]/.test(message.text) ? "TURKISH" : "DEFAULT",
        // Order news, not advertising: no consent filter.
        iysFilter: "NONE",
        referenceId: message.idempotencyKey,
      }
      const cached = tokens.get(apiKey)
      let answer = await post("/sms/v3/send", body, cached ?? (await newToken()))
      if (answer.status === 401 && cached) {
        answer = await post("/sms/v3/send", body, await newToken())
      }
      const { status, reply } = answer
      if (status === 202 && typeof reply.jobId === "string") return { providerId: reply.jobId }
      if (status === 422 && reply.code === "NO_DELIVERABLE_MESSAGES") {
        const [item] = (reply.rejectedItems ?? []) as { reason?: unknown }[]
        return { rejected: `netgsm refused the message: ${String(item?.reason ?? reply.code)}` }
      }
      throw failure("send", answer)
    },
  }
}

/** NetGSM for `sms` in `store.config.ts`; works on both targets. */
export const netgsm: SmsModule = {
  env: "OPENMERS_NETGSM_API_KEY",
  expects: "a NetGSM API key",
  create: (apiKey) => createNetgsmSmsProvider({ apiKey }),
}
