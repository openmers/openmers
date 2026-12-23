import { outbox, PUBLIC_ID_PREFIXES } from "@openmers/db"
import type { AtomicStatement, Db } from "../../platform"
import { newPublicId } from "../ids"

/** Outbox event the mailer consumes; no mail is sent inside the request. */
export const ADMIN_INVITE_EMAIL_EVENT = "admin.invite"

type InviteEmail = {
  adminPublicId: string
  email: string
  name: string
  token: string
  inviteUrl?: string
  requestId?: string
}

export function inviteEmailStatement(db: Db, mail: InviteEmail, now: number): AtomicStatement {
  const payload: Record<string, unknown> = {
    adminPublicId: mail.adminPublicId,
    email: mail.email,
    name: mail.name,
    token: mail.token,
  }
  if (mail.inviteUrl) {
    const url = new URL(mail.inviteUrl)
    // Fragment, not query: browsers never send it, so no access or proxy log records the token.
    url.hash = new URLSearchParams({ token: mail.token }).toString()
    payload.url = url.toString()
  }
  return db
    .insert(outbox)
    .values({
      publicId: newPublicId(PUBLIC_ID_PREFIXES.outbox),
      kind: "notify",
      event: ADMIN_INVITE_EMAIL_EVENT,
      payload,
      status: "pending",
      attempts: 0,
      // same priority as other `notify` rows (`features/outbox/types.ts`)
      priority: 0,
      nextAttemptAt: now,
      requestId: mail.requestId,
      createdAt: now,
      updatedAt: now,
    })
    .toSQL()
}
