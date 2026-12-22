import { adminInvites, adminUsers } from "@openmers/db"
import { and, eq, isNull } from "drizzle-orm"
import type { Platform } from "../../platform"
import { auditStatement } from "../audit"
import { newPublicId } from "../ids"
import { buildNotifyStatements } from "./handlers/shared"

export type ChangeAdminEmailInput = {
  admin: { id: number; publicId: string; name: string; email: string }
  email: string
  channelId: number
  requestId?: string
}

export type ChangeAdminEmailResult = { ok: true } | { ok: false; code: "EMAIL_TAKEN" }

/**
 * Moves an admin's sign-in to another address in one batch: the address, the open reset links mailed
 * to the old one, the audit row and a notice to the old address. The caller proves the password.
 * Lives beside the notifications because they already depend on `auth`.
 */
export async function changeAdminEmail(
  p: Pick<Platform, "db" | "atomic">,
  input: ChangeAdminEmailInput,
  now: number,
): Promise<ChangeAdminEmailResult> {
  const { admin } = input
  const email = input.email.trim().toLowerCase()
  if (email === admin.email) return { ok: true }
  try {
    await p.atomic([
      p.db
        .update(adminUsers)
        .set({ email, updatedAt: new Date(now) })
        .where(eq(adminUsers.id, admin.id))
        .toSQL(),
      p.db
        .update(adminInvites)
        .set({ acceptedAt: now })
        .where(and(eq(adminInvites.adminUserId, admin.id), isNull(adminInvites.acceptedAt)))
        .toSQL(),
      auditStatement(
        p.db,
        {
          actor: { type: "admin", id: admin.id },
          action: "admins:change_email",
          entityType: "admin_user",
          entityPublicId: admin.publicId,
          channelId: input.channelId,
          requestId: input.requestId,
        },
        now,
      ),
      ...(await buildNotifyStatements(p, {
        now,
        sourcePublicId: newPublicId("evt_"),
        type: "admin_email_changed",
        salesChannelId: null,
        recipient: admin.email,
        data: { name: admin.name, newEmail: email },
      })),
    ])
  } catch (error) {
    // the unique index on the address decides, so two admins racing for it cannot both win
    if (error instanceof Error && /UNIQUE constraint failed: admin_users/i.test(error.message)) {
      return { ok: false, code: "EMAIL_TAKEN" }
    }
    throw error
  }
  return { ok: true }
}
