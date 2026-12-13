import {
  adminInvites,
  adminSessions,
  adminVerifications,
  authHandoffs,
  authVerifications,
  passwordResetTokens,
  sessions,
} from "@openmers/db"
import { and, lte } from "drizzle-orm"
import { ADMIN_PASSWORD_RESET_WINDOW_MS } from "../features/auth/adminPasswordReset"
import type { Platform } from "../platform"

/**
 * Deletes expired auth rows: customer/admin sessions, verifications, password reset tokens, handoffs
 * and invites. Every lookup already rejects them; only the admin reset budget reads `admin_invites`
 * after expiry (rows created within its window), so those rows wait until the window has passed.
 */
export async function purgeExpiredAuth(
  p: Pick<Platform, "db" | "atomic">,
  now: number,
): Promise<number> {
  const at = new Date(now)
  const counts = await p.atomic([
    p.db.delete(sessions).where(lte(sessions.expiresAt, at)).toSQL(),
    p.db.delete(adminSessions).where(lte(adminSessions.expiresAt, at)).toSQL(),
    p.db.delete(authVerifications).where(lte(authVerifications.expiresAt, at)).toSQL(),
    p.db.delete(adminVerifications).where(lte(adminVerifications.expiresAt, at)).toSQL(),
    p.db.delete(passwordResetTokens).where(lte(passwordResetTokens.expiresAt, now)).toSQL(),
    p.db.delete(authHandoffs).where(lte(authHandoffs.expiresAt, now)).toSQL(),
    p.db
      .delete(adminInvites)
      .where(
        and(
          lte(adminInvites.expiresAt, now),
          lte(adminInvites.createdAt, now - ADMIN_PASSWORD_RESET_WINDOW_MS),
        ),
      )
      .toSQL(),
  ])
  return counts.reduce((sum, n) => sum + n, 0)
}
