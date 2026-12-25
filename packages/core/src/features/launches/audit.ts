import type { SQL } from "drizzle-orm"
import type { AtomicStatement } from "../../platform"
import { type AuditActor, auditStatement } from "../audit"
import type { LaunchCtx } from "./types"

function actorOf({ actor }: LaunchCtx): AuditActor {
  return actor.type === "admin" || actor.type === "app" || actor.type === "apiKey"
    ? { type: actor.type, id: actor.id }
    : { type: "system" }
}

export function launchAudit(
  ctx: LaunchCtx,
  publicId: string,
  action: string,
  when?: SQL,
): AtomicStatement {
  return auditStatement(
    ctx.platform.db,
    {
      actor: actorOf(ctx),
      action: `launches:${action}`,
      entityType: "launch",
      entityPublicId: publicId,
      channelId: ctx.channel.id,
      after: { publicId },
      requestId: ctx.requestId,
    },
    ctx.now,
    when,
  )
}
