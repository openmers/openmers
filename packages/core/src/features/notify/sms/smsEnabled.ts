import { notificationSettings } from "@openmers/db"
import { and, eq } from "drizzle-orm"
import type { Platform } from "../../../platform"
import type { SmsType } from "./texts"

/** On until the shop turns the message off. */
export async function smsEnabled(
  p: Pick<Platform, "db">,
  salesChannelId: number,
  type: SmsType,
): Promise<boolean> {
  const [setting] = await p.db
    .select({ enabled: notificationSettings.enabled })
    .from(notificationSettings)
    .where(
      and(
        eq(notificationSettings.salesChannelId, salesChannelId),
        eq(notificationSettings.type, type),
        eq(notificationSettings.channel, "sms"),
      ),
    )
    .limit(1)
  return setting?.enabled ?? true
}
