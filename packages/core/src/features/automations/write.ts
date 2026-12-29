import { automationMessages, automations } from "@openmers/db"
import { eq, inArray, sql } from "drizzle-orm"
import { localeOf } from "../../lib/locale"
import { m } from "../../paraglide/messages.js"
import { type AtomicStatement, sqlStatement } from "../../platform"
import { auditStatement } from "../audit"
import { BIRTH_DATE_FIELD } from "../customers"
import { auditActorOf } from "../customers/account/auditActor"
import { createFieldDefinition, listFieldDefinitions } from "../fieldDefinitions"
import { newPublicId, PUBLIC_ID_PREFIXES } from "../ids"
import { assertReady, checkedGroup, checkedMessages } from "./check"
import {
  automationRow,
  DEFAULT_DAYS,
  getAutomation,
  type MessageRow,
  messageRows,
  toMessage,
} from "./read"
import { passOverMembers } from "./starts"
import {
  type Automation,
  type AutomationCtx,
  AutomationError,
  type AutomationTrigger,
  type MessageInput,
} from "./types"

const NAME_MAX = 120

function checkedName(name: string): string {
  const value = name.trim()
  if (value === "" || value.length > NAME_MAX)
    throw new AutomationError("INVALID_INPUT", `the name has 1 to ${NAME_MAX} characters`)
  return value
}

const audit = (ctx: AutomationCtx, action: string, id: string, before: unknown, after: unknown) =>
  auditStatement(
    ctx.platform.db,
    {
      actor: auditActorOf(ctx.actor),
      action: `automations:${action}`,
      entityType: "automation",
      entityPublicId: id,
      channelId: ctx.channelId,
      before,
      after,
      requestId: ctx.requestId,
    },
    ctx.now,
  )

const saved = (ctx: AutomationCtx, id: string) =>
  getAutomation(ctx.platform, ctx.channelId, id, { days: DEFAULT_DAYS, now: ctx.now })

/** Writes the messages in their order; one that is known keeps its id, and with it its figures. */
function messageStatements(
  ctx: AutomationCtx,
  automation: string,
  messages: readonly MessageInput[],
  known: readonly MessageRow[],
): AtomicStatement[] {
  const { db } = ctx.platform
  const kept = new Set<number>()
  const writes = messages.map(({ id, ...message }, position) => {
    const row = known.find((one) => one.publicId === id && !kept.has(one.id))
    if (row) {
      kept.add(row.id)
      return db
        .update(automationMessages)
        .set({ ...message, position })
        .where(eq(automationMessages.id, row.id))
        .toSQL()
    }
    return db
      .insert(automationMessages)
      .values({
        ...message,
        position,
        publicId: newPublicId(PUBLIC_ID_PREFIXES.automation_messages),
        automationId: sql`(SELECT "id" FROM "automations" WHERE "public_id" = ${automation})`,
      })
      .toSQL()
  })
  const gone = known.filter((row) => !kept.has(row.id)).map((row) => row.id)
  if (gone.length === 0) return writes
  return [
    db.delete(automationMessages).where(inArray(automationMessages.id, gone)).toSQL(),
    ...writes,
  ]
}

/** The birthday is a custom field of the customer; the shop gets it with its first such automation. */
async function ensureBirthDate(ctx: AutomationCtx): Promise<void> {
  const { platform, now, actor, requestId = "" } = ctx
  const known = await listFieldDefinitions(platform.db, ["customer"])
  if (known.some((field) => field.key === BIRTH_DATE_FIELD)) return
  const named = (lang: string) => m.at_birth_date({}, { locale: localeOf(lang) })
  await createFieldDefinition(
    { platform, now, actor, requestId },
    {
      entity: "customer",
      key: BIRTH_DATE_FIELD,
      name: named("en"),
      type: "date",
      labels: { tr: named("tr"), ar: named("ar") },
    },
  )
}

export type NewAutomation = {
  name: string
  trigger: AutomationTrigger
  /** Public id of the customer group `group_joined` waits at. */
  group?: string | null
  messages: MessageInput[]
}

/** Writes an automation down, turned off. */
export async function createAutomation(
  ctx: AutomationCtx,
  input: NewAutomation,
): Promise<Automation> {
  const { platform: p, channelId, now } = ctx
  const name = checkedName(input.name)
  const messages = checkedMessages(input.messages)
  const groupId = await checkedGroup(ctx, input.trigger, input.group ?? null)
  if (input.trigger === "birthday") await ensureBirthDate(ctx)
  const publicId = newPublicId(PUBLIC_ID_PREFIXES.automations)
  await p.atomic([
    p.db
      .insert(automations)
      .values({
        publicId,
        channelId,
        name,
        trigger: input.trigger,
        groupId,
        createdAt: now,
        updatedAt: now,
      })
      .toSQL(),
    ...messageStatements(ctx, publicId, messages, []),
    audit(ctx, "create", publicId, undefined, { name, trigger: input.trigger }),
  ])
  return saved(ctx, publicId)
}

export type AutomationPatch = {
  name?: string
  enabled?: boolean
  group?: string | null
  /** All messages in their order; one left out is deleted. */
  messages?: MessageInput[]
}

/**
 * Changes an automation. Turning it on starts from now: whoever's turn already passed is left alone.
 * Turning it off also ends the way of everybody who is waiting for a next message.
 */
export async function updateAutomation(
  ctx: AutomationCtx,
  id: string,
  patch: AutomationPatch,
): Promise<Automation> {
  const { platform: p, channelId, now } = ctx
  const row = await automationRow(p, channelId, id)
  const known = await messageRows(p, row.id)
  const messages = patch.messages ? checkedMessages(patch.messages) : known.map((m) => toMessage(m))
  const name = patch.name === undefined ? row.name : checkedName(patch.name)
  const groupId =
    patch.group === undefined ? row.groupId : await checkedGroup(ctx, row.trigger, patch.group)
  const enabled = patch.enabled ?? row.enabledAt !== null
  if (enabled) await assertReady(ctx, { trigger: row.trigger, groupId }, messages)
  const starts = enabled && (row.enabledAt === null || groupId !== row.groupId)
  const enabledAt = enabled ? (starts ? now : row.enabledAt) : null
  await p.atomic([
    p.db
      .update(automations)
      .set({ name, groupId, enabledAt, updatedAt: now })
      .where(eq(automations.id, row.id))
      .toSQL(),
    ...(patch.messages ? messageStatements(ctx, id, messages, known) : []),
    ...(enabled
      ? []
      : [
          sqlStatement(
            sql`UPDATE "automation_runs" SET "next_at" = NULL WHERE "automation_id" = ${row.id}`,
          ),
        ]),
    ...(starts && row.trigger === "group_joined"
      ? [await passOverMembers(p, { id: row.id, channelId, groupId }, now)]
      : []),
    audit(
      ctx,
      "update",
      id,
      { name: row.name, enabled: row.enabledAt !== null },
      {
        name,
        enabled,
        messages: messages.map(({ subject, waitHours }) => ({ subject, waitHours })),
      },
    ),
  ])
  return saved(ctx, id)
}

export async function duplicateAutomation(ctx: AutomationCtx, id: string): Promise<Automation> {
  const from = await saved(ctx, id)
  const [row] = await ctx.platform.batch([
    sqlStatement(sql`SELECT "default_lang" AS lang FROM "channels" WHERE "id" = ${ctx.channelId}`),
  ])
  const name = m.at_copy({ name: from.name }, { locale: localeOf(row?.[0]?.lang) })
  return createAutomation(ctx, {
    name: name.slice(0, NAME_MAX),
    trigger: from.trigger,
    group: from.group?.name == null ? null : from.group.id,
    messages: from.messages.map(({ id: _, figures: __, ...message }) => message),
  })
}

/** Gone with its messages and figures; what waits to go out of it no longer does. */
export async function deleteAutomation(ctx: AutomationCtx, id: string): Promise<void> {
  const row = await automationRow(ctx.platform, ctx.channelId, id)
  await ctx.platform.atomic([
    ctx.platform.db.delete(automations).where(eq(automations.id, row.id)).toSQL(),
    audit(ctx, "delete", id, { name: row.name, trigger: row.trigger }, undefined),
  ])
}
