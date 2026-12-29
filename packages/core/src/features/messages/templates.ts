import { messageTemplates } from "@openmers/db"
import { and, desc, eq } from "drizzle-orm"
import type { CtxActor } from "../../ctx"
import { localeOf } from "../../lib/locale"
import { m } from "../../paraglide/messages.js"
import type { Platform } from "../../platform"
import { auditStatement } from "../audit"
import { auditActorOf } from "../customers/account/auditActor"
import { newPublicId, PUBLIC_ID_PREFIXES } from "../ids"
import { checkedBlocks } from "./check"
import { type MessageContent, MessageError } from "./types"

/** A message the shop keeps to start campaigns and automations from. */
export type MessageTemplate = MessageContent & {
  id: string
  name: string
  createdAt: number
  updatedAt: number
}
export type NewMessageTemplate = MessageContent & { name: string }

export type MessageTemplatesCtx = {
  platform: Pick<Platform, "db" | "atomic">
  channelId: number
  now: number
  actor: CtxActor
  requestId?: string
}

/** More than anybody keeps apart in a list. */
const MAX = 200
const NAME_MAX = 120

const toTemplate = (row: typeof messageTemplates.$inferSelect): MessageTemplate => ({
  id: row.publicId,
  name: row.name,
  channel: row.channel,
  subject: row.subject,
  previewText: row.previewText,
  blocks: row.blocks as MessageTemplate["blocks"],
  createdAt: row.createdAt,
  updatedAt: row.updatedAt,
})

const own = (channelId: number, id: string) =>
  and(eq(messageTemplates.channelId, channelId), eq(messageTemplates.publicId, id))

/** The shop's own templates, the one changed last first. */
export async function listMessageTemplates(
  p: Pick<Platform, "db">,
  channelId: number,
): Promise<MessageTemplate[]> {
  const rows = await p.db
    .select()
    .from(messageTemplates)
    .where(eq(messageTemplates.channelId, channelId))
    .orderBy(desc(messageTemplates.updatedAt), desc(messageTemplates.id))
    .limit(MAX)
  return rows.map(toTemplate)
}

export async function getMessageTemplate(
  p: Pick<Platform, "db">,
  channelId: number,
  id: string,
): Promise<MessageTemplate> {
  const [row] = await p.db.select().from(messageTemplates).where(own(channelId, id)).limit(1)
  if (!row) throw new MessageError("NOT_FOUND", "template not found")
  return toTemplate(row)
}

function checked<T extends Partial<NewMessageTemplate>>(input: T): T {
  const name = input.name?.trim()
  if (name !== undefined && (name === "" || name.length > NAME_MAX))
    throw new MessageError("INVALID_INPUT", `the name has 1 to ${NAME_MAX} characters`)
  return {
    ...input,
    ...(name === undefined ? {} : { name }),
    ...(input.subject === undefined ? {} : { subject: input.subject.trim() }),
    ...(input.previewText === undefined ? {} : { previewText: input.previewText.trim() }),
    ...(input.blocks === undefined ? {} : { blocks: checkedBlocks(input.blocks) }),
  }
}

const audit = (ctx: MessageTemplatesCtx, action: string, id: string, name: string) =>
  auditStatement(
    ctx.platform.db,
    {
      actor: auditActorOf(ctx.actor),
      action: `messageTemplates:${action}`,
      entityType: "message_template",
      entityPublicId: id,
      channelId: ctx.channelId,
      after: { name },
      requestId: ctx.requestId,
    },
    ctx.now,
  )

export async function createMessageTemplate(
  ctx: MessageTemplatesCtx,
  input: NewMessageTemplate,
): Promise<MessageTemplate> {
  const { platform: p, channelId, now } = ctx
  const values = checked(input)
  if ((await listMessageTemplates(p, channelId)).length >= MAX)
    throw new MessageError("INVALID_INPUT", `a shop keeps up to ${MAX} templates`)
  const publicId = newPublicId(PUBLIC_ID_PREFIXES.message_templates)
  await p.atomic([
    p.db
      .insert(messageTemplates)
      .values({ ...values, publicId, channelId, createdAt: now, updatedAt: now })
      .toSQL(),
    audit(ctx, "create", publicId, values.name),
  ])
  return getMessageTemplate(p, channelId, publicId)
}

export async function updateMessageTemplate(
  ctx: MessageTemplatesCtx,
  id: string,
  patch: Partial<NewMessageTemplate>,
): Promise<MessageTemplate> {
  const { platform: p, channelId, now } = ctx
  const values = checked(patch)
  const { name } = await getMessageTemplate(p, channelId, id)
  await p.atomic([
    p.db
      .update(messageTemplates)
      .set({ ...values, updatedAt: now })
      .where(own(channelId, id))
      .toSQL(),
    audit(ctx, "update", id, values.name ?? name),
  ])
  return getMessageTemplate(p, channelId, id)
}

export async function duplicateMessageTemplate(
  ctx: MessageTemplatesCtx,
  id: string,
  lang: string,
): Promise<MessageTemplate> {
  const { name, channel, subject, previewText, blocks } = await getMessageTemplate(
    ctx.platform,
    ctx.channelId,
    id,
  )
  const copy = m.at_copy({ name }, { locale: localeOf(lang) }).slice(0, NAME_MAX)
  return createMessageTemplate(ctx, { name: copy, channel, subject, previewText, blocks })
}

export async function deleteMessageTemplate(ctx: MessageTemplatesCtx, id: string): Promise<void> {
  const { platform: p, channelId } = ctx
  const { name } = await getMessageTemplate(p, channelId, id)
  await p.atomic([
    p.db.delete(messageTemplates).where(own(channelId, id)).toSQL(),
    audit(ctx, "delete", id, name),
  ])
}
