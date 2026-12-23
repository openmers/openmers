import type { Platform } from "../../../platform"
import { requestOutside, ServiceError } from "../../serviceKeys"
import type { EmailMessage, EmailProvider } from "../ports/email"
import { loadMailService, type MailServiceConfig } from "./config"

type P = Pick<Platform, "db" | "secrets" | "outside">

/** `"Shop" <a@b.c>` → its two parts. */
function sender(from: string): { name: string; address: string } {
  const named = /^\s*"?([^"<]*?)"?\s*<([^>]+)>\s*$/.exec(from)
  return named ? { name: named[1] ?? "", address: named[2] ?? "" } : { name: "", address: from }
}

/** `"{{headers}}"` as a whole value becomes the message's extra headers, or goes when it has none. */
function withHeaders(body: unknown, headers: Record<string, string> | undefined): unknown {
  if (body === "{{headers}}") return headers
  if (Array.isArray(body)) return body.map((entry) => withHeaders(entry, headers))
  if (typeof body !== "object" || body === null) return body
  return Object.fromEntries(
    Object.entries(body).map(([name, value]) => [name, withHeaders(value, headers)]),
  )
}

function replyId(text: string): string | null {
  try {
    const reply = JSON.parse(text) as Record<string, unknown>
    const id = reply.id ?? reply.messageId ?? reply.MessageID
    return typeof id === "string" && id !== "" ? id : null
  } catch {
    return null
  }
}

/** Sends mail with the one request a mail service was set up with. */
export function serviceEmailProvider(p: P, config: MailServiceConfig): EmailProvider {
  return {
    async send(message: EmailMessage) {
      const from = sender(message.from)
      const extra = Object.entries(message.headers ?? {})
      const values: Record<string, string> = {
        to: message.to,
        from: message.from,
        fromEmail: from.address,
        fromName: from.name,
        replyTo: message.replyTo ?? from.address,
        subject: message.subject,
        html: message.html,
        text: message.text,
        id: message.idempotencyKey,
        ...Object.fromEntries(extra.map(([, value], index) => [`header${index}`, value])),
      }
      const headers = extra.length
        ? Object.fromEntries(extra.map(([name], index) => [name, `{{header${index}}}`]))
        : undefined
      const answer = await requestOutside(
        p,
        {
          method: "POST",
          url: config.url,
          headers: config.headers,
          body: withHeaders(config.body, headers),
        },
        values,
      )
      if (answer.status >= 200 && answer.status < 300) {
        return { providerId: replyId(answer.text) ?? message.idempotencyKey }
      }
      // it already took this id with another body: a retry renders fresh links, so the first mail is out
      if (answer.status === 409 && /idempoten/i.test(answer.text)) {
        return { providerId: message.idempotencyKey }
      }
      const host = new URL(config.url).hostname
      throw new ServiceError(
        "UNREACHABLE",
        `${host} answered ${answer.status}: ${answer.text.slice(0, 300)}`,
      )
    },
  }
}

/** Who sends the shop's mail: the service chosen in the admin, else what the server was set up with. */
export async function currentSender(
  p: P,
  server?: { email?: EmailProvider; from?: string },
): Promise<{ email: EmailProvider; from?: string } | undefined> {
  const { active } = await loadMailService(p.db)
  if (active) return { email: serviceEmailProvider(p, active), from: active.from }
  return server?.email ? { email: server.email, from: server.from } : undefined
}
