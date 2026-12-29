import type { MessageBlock } from "@openmers/contract/messageBlocks"
import { automationMessages, automations, customerGroups } from "@openmers/db"
import { and, asc, desc, eq, inArray, type SQL } from "drizzle-orm"
import type { Platform } from "../../platform"
import { messageFigures, sumFigures } from "./figures"
import { type Automation, AutomationError, type AutomationFigures } from "./types"

type P = Pick<Platform, "db" | "batch">
type Range = { days: number; now: number }
export type MessageRow = typeof automationMessages.$inferSelect

const NO_FIGURES: AutomationFigures = { sent: 0, clicks: 0, orders: 0, sales: [] }

export const toMessage = (row: MessageRow, figures = NO_FIGURES) => ({
  id: row.publicId,
  channel: row.channel,
  active: row.active,
  waitHours: row.waitHours,
  orderNumber: row.orderNumber,
  unlessOrdered: row.unlessOrdered,
  subject: row.subject,
  previewText: row.previewText,
  blocks: row.blocks as MessageBlock[],
  figures,
})

async function load(p: P, channelId: number, { days, now }: Range, only?: SQL) {
  const rows = await p.db
    .select({
      automation: automations,
      groupPublicId: customerGroups.publicId,
      groupName: customerGroups.name,
    })
    .from(automations)
    .leftJoin(customerGroups, eq(customerGroups.id, automations.groupId))
    .where(and(eq(automations.channelId, channelId), only))
    .orderBy(desc(automations.createdAt), desc(automations.id))
    .limit(200)
  if (rows.length === 0) return []
  const ids = rows.map(({ automation }) => automation.id)
  const [messages, figures] = await Promise.all([
    p.db
      .select()
      .from(automationMessages)
      .where(inArray(automationMessages.automationId, ids))
      .orderBy(asc(automationMessages.position)),
    messageFigures(p, channelId, days, now),
  ])
  return rows.map(({ automation, groupPublicId, groupName }): Automation => {
    const own = messages
      .filter((message) => message.automationId === automation.id)
      .map((message) => toMessage(message, figures.get(message.id)))
    return {
      id: automation.publicId,
      name: automation.name,
      trigger: automation.trigger,
      group:
        automation.groupId === null
          ? null
          : { id: groupPublicId ?? String(automation.groupId), name: groupName },
      enabled: automation.enabledAt !== null,
      messages: own,
      figures: sumFigures(own.map((message) => message.figures)),
      createdAt: automation.createdAt,
      updatedAt: automation.updatedAt,
    }
  })
}

export const DEFAULT_DAYS = 30

/** The shop's automations, the newest first, with what they brought in the last `days` days. */
export const listAutomations = (p: P, channelId: number, range: Range): Promise<Automation[]> =>
  load(p, channelId, range)

export async function getAutomation(
  p: P,
  channelId: number,
  id: string,
  range: Range,
): Promise<Automation> {
  const [found] = await load(p, channelId, range, eq(automations.publicId, id))
  if (!found) throw new AutomationError("NOT_FOUND", "automation not found")
  return found
}

export async function automationRow(p: Pick<Platform, "db">, channelId: number, id: string) {
  const [row] = await p.db
    .select()
    .from(automations)
    .where(and(eq(automations.publicId, id), eq(automations.channelId, channelId)))
    .limit(1)
  if (!row) throw new AutomationError("NOT_FOUND", "automation not found")
  return row
}

export const messageRows = (p: Pick<Platform, "db">, automationId: number) =>
  p.db
    .select()
    .from(automationMessages)
    .where(eq(automationMessages.automationId, automationId))
    .orderBy(asc(automationMessages.position))
