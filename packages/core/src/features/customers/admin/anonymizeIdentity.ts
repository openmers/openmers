import {
  accounts,
  authHandoffs,
  authVerifications,
  notificationLog,
  outbox,
  passkeys,
  passwordResetTokens,
  sessions,
  twoFactors,
} from "@openmers/db"
import { and, eq, inArray, type SQL, sql } from "drizzle-orm"
import { escapeLike } from "../../../lib/like"
import type { AtomicStatement, Db } from "../../../platform"

export type ErasedIdentity = {
  customerId: number
  email: string
  phone: string | null
  userId: number | null
  userEmail: string | null
}

/**
 * Erasure: delivery traces and the linked account's sign-in rows. Every statement runs only when
 * `erased` holds, so a refused batch deletes nothing.
 */
export function identityErasureStatements(
  db: Db,
  who: ErasedIdentity,
  erased: SQL,
): AtomicStatement[] {
  const { customerId, userId, userEmail } = who
  // Whole JSON text values, or the address in angle brackets (`Name <mail>`); never a bare
  // substring (`joan@` vs `an@`).
  const payloadHas = (value: string) =>
    sql`EXISTS (SELECT 1 FROM json_tree(${outbox.payload}) WHERE type = 'text' AND (lower(value) = lower(${value})
      OR lower(value) LIKE lower(${`%<${escapeLike(value)}>%`}) ESCAPE '\\'))`
  const verificationMatch = userEmail
    ? sql`(${authVerifications.identifier} = ${userEmail}
        OR ${authVerifications.identifier} LIKE ${`%:${escapeLike(userEmail)}`} ESCAPE '\\'
        OR ${authVerifications.value} = ${String(userId)})`
    : null

  return [
    // Delivery traces: the recipient column is rewritten; unsent jobs for this address are dropped
    // and finished/dead ones lose their payload body (it carries the address and name).
    ...[who.email, who.phone]
      .filter((v): v is string => !!v)
      .flatMap((value) => [
        db
          .update(notificationLog)
          .set({ recipient: `anon+${customerId}@invalid` })
          .where(and(sql`lower(${notificationLog.recipient}) = lower(${value})`, erased))
          .toSQL(),
        db
          .delete(outbox)
          .where(and(inArray(outbox.status, ["pending", "failed"]), payloadHas(value), erased))
          .toSQL(),
        db
          .update(outbox)
          .set({ payload: {} })
          .where(
            and(inArray(outbox.status, ["sending", "sent", "dead"]), payloadHas(value), erased),
          )
          .toSQL(),
      ]),
    db
      .delete(sessions)
      .where(and(eq(sessions.customerId, customerId), erased))
      .toSQL(),
    ...(userId === null
      ? []
      : [
          db
            .delete(sessions)
            .where(and(eq(sessions.userId, userId), erased))
            .toSQL(),
          db
            .delete(accounts)
            .where(and(eq(accounts.userId, userId), erased))
            .toSQL(),
          db
            .delete(passkeys)
            .where(and(eq(passkeys.userId, userId), erased))
            .toSQL(),
          db
            .delete(twoFactors)
            .where(and(eq(twoFactors.userId, userId), erased))
            .toSQL(),
          ...(verificationMatch
            ? [db.delete(authVerifications).where(and(verificationMatch, erased)).toSQL()]
            : []),
          db
            .delete(passwordResetTokens)
            .where(and(eq(passwordResetTokens.userId, userId), erased))
            .toSQL(),
          db
            .delete(authHandoffs)
            .where(and(eq(authHandoffs.userId, userId), erased))
            .toSQL(),
        ]),
  ]
}
