// Resend e-mail provider: plain `fetch`, so it runs on Node and on Workers alike.

import type { EmailMessage, EmailModule, EmailProvider, EmailSendResult } from "@openmers/core"

const DEFAULT_BASE_URL = "https://api.resend.com"
const TIMEOUT_MS = 10_000

export type ResendEmailOptions = {
  apiKey: string
  /** Test double's address; defaults to the real API. */
  baseUrl?: string
  fetch?: typeof fetch
}

type ResendReply = { id?: unknown; name?: unknown; message?: unknown }

export function createResendEmailProvider(options: ResendEmailOptions): EmailProvider {
  const { apiKey, baseUrl = DEFAULT_BASE_URL } = options
  const doFetch = options.fetch ?? ((input, init) => fetch(input, init))
  return {
    async send(message: EmailMessage): Promise<EmailSendResult> {
      const response = await doFetch(`${baseUrl}/emails`, {
        method: "POST",
        headers: {
          authorization: `Bearer ${apiKey}`,
          "content-type": "application/json",
          "idempotency-key": message.idempotencyKey,
        },
        body: JSON.stringify({
          from: message.from,
          to: [message.to],
          ...(message.replyTo ? { reply_to: message.replyTo } : {}),
          subject: message.subject,
          html: message.html,
          text: message.text,
          ...(message.headers ? { headers: message.headers } : {}),
        }),
        signal: AbortSignal.timeout(TIMEOUT_MS),
      })
      const reply = ((await response.json().catch(() => null)) ?? {}) as ResendReply
      if (response.ok && typeof reply.id === "string") return { providerId: reply.id }
      // The key was already accepted with another body: a retry after a lost reply renders fresh
      // links, so the first mail is out and sending again would only duplicate it.
      if (response.status === 409 && reply.name === "invalid_idempotent_request") {
        return { providerId: message.idempotencyKey }
      }
      const reason = `${response.status} ${String(reply.name ?? "")} ${String(reply.message ?? "")}`
      throw new Error(
        `resend send failed: ${reason.split(apiKey).join("[redacted]").slice(0, 300)}`,
      )
    },
  }
}

/** Resend for `email` in `store.config.ts`; works on both targets. */
export const resend: EmailModule = {
  env: "OPENMERS_RESEND_API_KEY",
  expects: "a Resend API key",
  create: (apiKey) => createResendEmailProvider({ apiKey }),
}
