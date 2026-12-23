import type { SQL } from "drizzle-orm"
import type { AtomicStatement, Db } from "../../platform"
import { encodeCrockford } from "../ids"
import { enqueueStatement } from "../outbox"
import type { EmailConfirmation } from "./signer"

/** Asks the mail side for one confirmation mail. */
export const EMAIL_CONFIRM_EVENT = "email.confirm_requested"

const HOUR_MS = 60 * 60 * 1000

export type EmailConfirmRequest = Omit<EmailConfirmation, "issuedAt"> & {
  lang: string
  /** Stock request: the variant the mail names. */
  variantId?: number
}

/**
 * Queues the mail, at most one per address, kind and channel in an hour: anyone can type someone
 * else's address into the form.
 */
export async function emailConfirmStatement(
  db: Db,
  request: EmailConfirmRequest,
  now: number,
  when?: SQL,
): Promise<AtomicStatement> {
  const { kind, email, channelId } = request
  const key = [EMAIL_CONFIRM_EVENT, kind, email, channelId, Math.floor(now / HOUR_MS)].join("\0")
  const digest = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(key))
  const publicId = `evt_${encodeCrockford(new Uint8Array(digest), 10)}`
  return enqueueStatement(
    db,
    {
      publicId,
      kind: "event",
      event: EMAIL_CONFIRM_EVENT,
      payload: { ...request },
      // makes a second row with the same id a no-op, also after the first one was sent
      dedupeKey: publicId,
    },
    now,
    when,
  )
}
