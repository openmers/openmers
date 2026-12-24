import { channels, emailAutomationKinds, emailAutomations } from "@openmers/db"
import { eq } from "drizzle-orm"
import type { Platform } from "../../platform"
import { defaultMail } from "./texts"
import { type AutomationKind, type AutomationView, DEFAULT_DELAY_HOURS } from "./types"

type P = Pick<Platform, "db">

/** Every kind in its fixed order, with the built-in text where the shop has none of its own. */
export async function listAutomations(p: P, channelId: number): Promise<AutomationView[]> {
  const [rows, [channel]] = await Promise.all([
    p.db.select().from(emailAutomations).where(eq(emailAutomations.channelId, channelId)),
    p.db
      .select({ lang: channels.defaultLang })
      .from(channels)
      .where(eq(channels.id, channelId))
      .limit(1),
  ])
  return emailAutomationKinds.map((kind) => {
    const row = rows.find((candidate) => candidate.kind === kind)
    if (!row)
      return {
        kind,
        enabled: false,
        delayHours: DEFAULT_DELAY_HOURS[kind],
        ...defaultMail(kind, channel?.lang ?? "en"),
        sentCount: 0,
      }
    return {
      kind,
      enabled: row.enabledAt !== null,
      delayHours: row.delayHours,
      subject: row.subject,
      body: row.body,
      sentCount: row.sentCount,
    }
  })
}

export async function getAutomation(
  p: P,
  channelId: number,
  kind: AutomationKind,
): Promise<AutomationView> {
  const found = (await listAutomations(p, channelId)).find((view) => view.kind === kind)
  if (!found) throw new Error(`unknown automation ${kind}`)
  return found
}
