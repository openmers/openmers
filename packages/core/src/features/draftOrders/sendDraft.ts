import { sql } from "drizzle-orm"
import { sqlStatement } from "../../platform"
import { auditStatement } from "../audit"
import { auditActorOf } from "../catalog/products/types"
import { buildNotifyStatements, type DraftOrderMailData, toNotificationLang } from "../notify"
import type { DraftOrderCtx } from "./types"

/** E-mails the payment link of a draft and remembers when. */
export async function sendDraftOrder(
  ctx: DraftOrderCtx,
  input: { id: string; to: string; lang: string; data: DraftOrderMailData },
): Promise<void> {
  const p = ctx.platform
  await p.atomic([
    ...(await buildNotifyStatements(p, {
      now: ctx.now,
      // each send is a mail of its own, also the second one for the same draft
      sourcePublicId: `${input.id}:${ctx.now}`,
      type: "draft_order",
      salesChannelId: ctx.channel.id,
      lang: toNotificationLang(input.lang),
      recipient: input.to,
      data: input.data,
    })),
    sqlStatement(sql`UPDATE "draft_orders" SET "sent_at" = ${ctx.now}, "updated_at" = ${ctx.now}
      WHERE "public_id" = ${input.id}`),
    auditStatement(
      p.db,
      {
        actor: auditActorOf(ctx),
        action: "orders:draft",
        entityType: "draft_order",
        entityPublicId: input.id,
        channelId: ctx.channel.id,
        after: { sent: true },
        requestId: ctx.requestId,
      },
      ctx.now,
    ),
  ])
}
