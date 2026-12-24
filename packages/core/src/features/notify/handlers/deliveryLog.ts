// `notification_log` writer and provider-error redaction. The log keeps a masked recipient only, so a
// provider message that echoes the address, the reset URL or the token is scrubbed before it lands
// in `error` (15-bildirimler §8).
import { notificationLog } from "@openmers/db"
import type { AtomicStatement, Platform } from "../../../platform"
import { maskRecipient } from "../log/maskRecipient"

const MAX_ERROR_LENGTH = 500

export type LogStatus = "sent" | "failed" | "skipped_no_provider"

export type LogInput = {
  type: string
  channel: "email" | "sms"
  salesChannelId: number
  recipient: string
  status: LogStatus
  providerId: string | null
  error: string | null
  outboxPublicId: string
  /** Payload of the delivery row; its `about` ties the message to an order. */
  payload?: Record<string, unknown>
  now: number
}

export function safeError(error: unknown, secrets: readonly string[]): string {
  let message = error instanceof Error ? error.message : String(error)
  for (const secret of secrets) {
    if (secret.length > 0) message = message.split(secret).join("[redacted]")
  }
  message = message
    .replace(/[^\s@]+@[^\s@]+/g, "[email]")
    .replace(/otk_[A-Za-z0-9_-]+/g, "[token]")
    .replace(/https?:\/\/\S+/g, "[url]")
  return message.slice(0, MAX_ERROR_LENGTH)
}

const idOf = (value: unknown) => (typeof value === "string" ? value : null)

/** One row per outbox id; a retried delivery overwrites the earlier failure. */
export function logStatement(p: Pick<Platform, "db">, input: LogInput): AtomicStatement {
  const about = (input.payload?.about ?? {}) as Record<string, unknown>
  const row = {
    type: input.type,
    channel: input.channel,
    salesChannelId: input.salesChannelId,
    recipient: maskRecipient(input.recipient),
    status: input.status,
    providerId: input.providerId,
    error: input.error,
    outboxPublicId: input.outboxPublicId,
    orderPublicId: idOf(about.order),
    fulfillmentPublicId: idOf(about.fulfillment),
    createdAt: input.now,
  }
  return p.db
    .insert(notificationLog)
    .values(row)
    .onConflictDoUpdate({
      target: notificationLog.outboxPublicId,
      set: {
        type: row.type,
        channel: row.channel,
        salesChannelId: row.salesChannelId,
        recipient: row.recipient,
        status: row.status,
        providerId: row.providerId,
        error: row.error,
      },
    })
    .toSQL()
}

export async function writeLog(p: Pick<Platform, "db" | "atomic">, input: LogInput): Promise<void> {
  await p.atomic([logStatement(p, input)])
}
