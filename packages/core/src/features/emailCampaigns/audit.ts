import type { SQL } from "drizzle-orm"
import { ANONYMOUS_ACTOR, type CtxActor } from "../../ctx"
import type { AtomicStatement, Platform } from "../../platform"
import { auditStatement } from "../audit"
import { auditActorOf } from "../customers/account/auditActor"

/** Who performed a campaign command; omitted by internal callers, which audit as the system. */
export type CampaignAuditInfo = { actor?: CtxActor; requestId?: string }

/** Audit row for a campaign command; campaigns span every channel, so no channel id. */
export function campaignAuditStatement(
  db: Platform["db"],
  info: CampaignAuditInfo | undefined,
  entry: { action: string; publicId: string; before?: unknown; after?: unknown },
  now: number,
  when?: SQL,
): AtomicStatement {
  return auditStatement(
    db,
    {
      actor: auditActorOf(info?.actor ?? ANONYMOUS_ACTOR),
      action: entry.action,
      entityType: "email_campaign",
      entityPublicId: entry.publicId,
      before: entry.before,
      after: entry.after,
      requestId: info?.requestId,
    },
    now,
    when,
  )
}
