// Shared e-mail layout (15-bildirimler §4): the shop name above one card, colours taken from
// `packages/tokens`. Mail clients ignore stylesheets, so the styles are inline and in hex.
import { channels } from "@openmers/db"
import { tokens } from "@openmers/tokens"
import { eq } from "drizzle-orm"
import { escapeHtml } from "../../../lib/html"
import type { Platform } from "../../../platform"
import { loadStoreBrand } from "../../settings"

/** `rgba(r, g, b, 1)` → `#rrggbb`; several mail clients do not read `rgba()`. */
function hex(color: string): string {
  const parts = color.match(/\d+/g)?.slice(0, 3) ?? []
  return `#${parts.map((part) => Number(part).toString(16).padStart(2, "0")).join("")}`
}

const light = tokens.colors.light

export type EmailBrand = { address: string; logoUrl: string | null }

/** Store address under the card, one escaped line each; empty when unset. */
function addressFooter(address: string): string {
  const lines = address
    .split(/\r?\n/)
    .map((line) => line.trim())
    .filter((line) => line.length > 0)
    .map((line) => escapeHtml(line))
  if (lines.length === 0) return ""
  return (
    `<p style="margin:16px 0 0;font-size:12px;color:${hex(light["muted-foreground"])}">` +
    `${lines.join("<br>")}</p>`
  )
}

/** Wraps a rendered body. A template that is already a full document is left as written. */
export function wrapEmail(body: string, shopName: string, brand?: EmailBrand): string {
  if (/<html[\s>]/i.test(body)) return body
  const logo = brand?.logoUrl
    ? `<img src="${escapeHtml(brand.logoUrl)}" alt="${escapeHtml(shopName)}" height="48" ` +
      `style="display:block;margin:0 0 12px;border:0">`
    : ""
  const title = shopName
    ? `<p style="margin:0 0 16px;font-weight:600">${escapeHtml(shopName)}</p>`
    : ""
  return (
    `<!doctype html><html><head><meta charset="utf-8">` +
    `<meta name="viewport" content="width=device-width,initial-scale=1"></head>` +
    `<body style="margin:0;padding:24px;background:${hex(light.background)};` +
    `color:${hex(light.foreground)};font-family:Arial,sans-serif;font-size:14px;line-height:1.5">` +
    `<div style="max-width:560px;margin:0 auto">${logo}${title}` +
    `<div style="padding:24px;background:${hex(light.card)};` +
    `border:1px solid ${hex(light.border)};border-radius:8px">${body}</div>` +
    `${addressFooter(brand?.address ?? "")}</div></body></html>`
  )
}

/** `wrapEmail` with the channel's customer-facing name (`statement_name`) and store logo/address. */
export async function layoutForChannel(
  p: Pick<Platform, "db" | "storage">,
  channelId: number,
  body: string,
): Promise<string> {
  const [channel] = await p.db
    .select({ name: channels.statementName })
    .from(channels)
    .where(eq(channels.id, channelId))
    .limit(1)
  return wrapEmail(body, channel?.name ?? "", await loadStoreBrand(p, channelId))
}
