import { appInstallations, outbox } from "@openmers/db"
import { and, eq, inArray, ne, sql } from "drizzle-orm"
import type { Platform } from "../../platform"
import { auditStatement } from "../audit"
import { enqueueStatement } from "../outbox"
import { AppError } from "./types"
import { webhookUrlsForTopic } from "./webhooks/subscriptionIndex"

/** Sent only to the app being removed; the delivery worker accepts this topic for an uninstalled row. */
export const APP_UNINSTALLED_TOPIC = "app.uninstalled"

export type UninstallAppInput = {
  publicId: string
  adminUserId: number
}

/**
 * Marks the installation `uninstalled` and bumps `version`; the token stops working immediately because
 * `appByToken` only accepts `active`. The row (and its token hash) stays as the audit actor.
 * An app subscribed to `app.uninstalled` (and not suspended) gets that delivery in the same `atomic()`;
 * its other queued webhook rows settle as `sent` there too, so they never retry into `dead`.
 * Returns `false` when there is no active installation with this id.
 */
export async function uninstallApp(
  p: Pick<Platform, "db" | "atomic">,
  input: UninstallAppInput,
  now: number,
): Promise<boolean> {
  const [app] = await p.db
    .select({
      id: appInstallations.id,
      manifest: appInstallations.manifest,
      webhooksSuspendedAt: appInstallations.webhooksSuspendedAt,
    })
    .from(appInstallations)
    .where(eq(appInstallations.publicId, input.publicId))
    .limit(1)
  // Guarded statements run before the UPDATE: the guard reads the pre-uninstall state.
  const guard = sql`EXISTS (SELECT 1 FROM ${appInstallations}
    WHERE ${appInstallations.publicId} = ${input.publicId}
      AND ${appInstallations.status} <> 'uninstalled')`
  const update = p.db
    .update(appInstallations)
    .set({
      status: "uninstalled",
      uninstalledAt: now,
      updatedAt: now,
      version: sql`${appInstallations.version} + 1`,
    })
    .where(
      and(
        eq(appInstallations.publicId, input.publicId),
        ne(appInstallations.status, "uninstalled"),
      ),
    )
    .toSQL()
  const audit = auditStatement(
    p.db,
    {
      actor: { type: "admin", id: input.adminUserId },
      action: "apps:uninstall",
      entityType: "app_installation",
      entityPublicId: input.publicId,
      before: { status: "active" },
      after: { status: "uninstalled", uninstalledAt: now },
    },
    now,
    guard,
  )
  // Runs before the notice insert and under the guard, so it never settles an `app.uninstalled` row.
  const settle = app
    ? [
        p.db
          .update(outbox)
          .set({ status: "sent", claimedAt: null, lastError: "app uninstalled", updatedAt: now })
          .where(
            and(
              eq(outbox.appInstallationId, app.id),
              eq(outbox.kind, "webhook"),
              inArray(outbox.status, ["pending", "failed"]),
              guard,
            ),
          )
          .toSQL(),
      ]
    : []
  const notify =
    app && app.webhooksSuspendedAt === null
      ? webhookUrlsForTopic(app.manifest, APP_UNINSTALLED_TOPIC).map((webhookUrl) =>
          enqueueStatement(
            p.db,
            {
              kind: "webhook",
              event: APP_UNINSTALLED_TOPIC,
              payload: { app: input.publicId, uninstalledAt: now },
              appInstallationId: app.id,
              webhookUrl,
            },
            now,
            guard,
          ),
        )
      : []
  const result = await p.atomic([...settle, ...notify, audit, update])
  return (result.at(-1) ?? 0) > 0
}

/** Loads an installation that must still be installed; `APP_NOT_FOUND` otherwise. */
export async function requireInstalledApp(p: Pick<Platform, "db">, publicId: string) {
  const [row] = await p.db
    .select()
    .from(appInstallations)
    .where(eq(appInstallations.publicId, publicId))
    .limit(1)
  if (!row || row.status === "uninstalled") {
    throw new AppError("APP_NOT_FOUND", "app is not installed")
  }
  return row
}
