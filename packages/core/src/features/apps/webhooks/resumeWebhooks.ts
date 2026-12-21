import { appInstallations, outbox } from "@openmers/db"
import { and, eq, inArray, isNotNull, ne, sql } from "drizzle-orm"
import type { Platform } from "../../../platform"
import { auditStatement } from "../../audit"

export type ResumeWebhooksInput = {
  publicId: string
  adminUserId: number
}

/**
 * Clears `webhooks_suspended_at` and the failure counter so deliveries start again (`apps:write`);
 * the app's deferred webhook rows become due now instead of waiting out the deferral.
 * `false` when no suspended, still-installed app has this id.
 */
export async function resumeWebhooks(
  p: Pick<Platform, "db" | "atomic">,
  input: ResumeWebhooksInput,
  now: number,
): Promise<boolean> {
  const update = p.db
    .update(appInstallations)
    .set({
      webhooksSuspendedAt: null,
      consecutiveFailures: 0,
      updatedAt: now,
      version: sql`${appInstallations.version} + 1`,
    })
    .where(
      and(
        eq(appInstallations.publicId, input.publicId),
        ne(appInstallations.status, "uninstalled"),
        isNotNull(appInstallations.webhooksSuspendedAt),
      ),
    )
    .toSQL()
  // Audit runs first on the update's pre-state, so a losing concurrent resume writes no row.
  const guard = sql`EXISTS (SELECT 1 FROM ${appInstallations}
    WHERE ${appInstallations.publicId} = ${input.publicId}
      AND ${appInstallations.status} <> 'uninstalled'
      AND ${appInstallations.webhooksSuspendedAt} IS NOT NULL)`
  const audit = auditStatement(
    p.db,
    {
      actor: { type: "admin", id: input.adminUserId },
      action: "apps:webhooks_resumed",
      entityType: "app_installation",
      entityPublicId: input.publicId,
      after: { webhooksSuspendedAt: null, consecutiveFailures: 0 },
    },
    now,
    guard,
  )
  const requeue = p.db
    .update(outbox)
    .set({ nextAttemptAt: now, updatedAt: now })
    .where(
      and(
        eq(outbox.kind, "webhook"),
        inArray(outbox.status, ["pending", "failed"]),
        inArray(
          outbox.appInstallationId,
          p.db
            .select({ id: appInstallations.id })
            .from(appInstallations)
            .where(eq(appInstallations.publicId, input.publicId)),
        ),
      ),
    )
    .toSQL()
  const [, affected = 0] = await p.atomic([audit, update, requeue])
  return affected > 0
}
