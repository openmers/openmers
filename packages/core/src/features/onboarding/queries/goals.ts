import { sql } from "drizzle-orm"
import type { Platform } from "../../../platform"

type Probes = Record<
  | "promotion"
  | "welcomeMail"
  | "cartMail"
  | "market"
  | "currency"
  | "group"
  | "campaign"
  | "winBackMail",
  number
>

const probes = (channelId: number) => sql<Probes>`SELECT
  EXISTS (SELECT 1 FROM promotion_channels pc JOIN promotions p ON p.id = pc.promotion_id
    WHERE pc.channel_id = ${channelId} AND p.enabled = 1) AS promotion,
  EXISTS (SELECT 1 FROM automations
    WHERE channel_id = ${channelId} AND trigger = 'subscribed' AND enabled_at IS NOT NULL) AS welcomeMail,
  EXISTS (SELECT 1 FROM automations WHERE channel_id = ${channelId}
    AND trigger IN ('cart_abandoned', 'checkout_abandoned') AND enabled_at IS NOT NULL) AS cartMail,
  (SELECT COUNT(*) FROM markets WHERE channel_id = ${channelId} AND enabled = 1) > 1 AS market,
  EXISTS (SELECT 1 FROM price_lists pl JOIN channels c ON c.id = pl.channel_id
    WHERE pl.channel_id = ${channelId} AND pl.currency <> c.default_currency) AS currency,
  EXISTS (SELECT 1 FROM customer_groups) AS "group",
  EXISTS (SELECT 1 FROM email_campaigns
    WHERE channel_id = ${channelId} AND status <> 'draft') AS campaign,
  EXISTS (SELECT 1 FROM automations a JOIN automation_messages am ON am.automation_id = a.id
    WHERE a.channel_id = ${channelId} AND a.trigger = 'order_placed' AND am.unless_ordered = 1
      AND a.enabled_at IS NOT NULL) AS winBackMail`

/** Ways to grow a running shop, each a few tasks; done is read from what the shop has, never ticked. */
export async function readGoals(
  p: Pick<Platform, "db">,
  channel: { id: number; langs: readonly string[] },
) {
  const row = await p.db.get<Probes>(probes(channel.id))
  const has = (key: keyof Probes) => Number(row?.[key] ?? 0) === 1
  return [
    {
      key: "conversion" as const,
      tasks: [
        { key: "promotion" as const, done: has("promotion") },
        { key: "cart_reminder" as const, done: has("cartMail") },
        { key: "welcome_mail" as const, done: has("welcomeMail") },
      ],
    },
    {
      key: "abroad" as const,
      tasks: [
        { key: "language" as const, done: channel.langs.length > 1 },
        { key: "market" as const, done: has("market") },
        { key: "currency" as const, done: has("currency") },
      ],
    },
    {
      key: "returning" as const,
      tasks: [
        { key: "group" as const, done: has("group") },
        { key: "campaign" as const, done: has("campaign") },
        { key: "win_back_mail" as const, done: has("winBackMail") },
      ],
    },
  ]
}
