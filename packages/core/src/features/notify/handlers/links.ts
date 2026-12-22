// Addresses inside notification mails, resolved at send time from the configured addresses and the
// channel's domains; never from a request header.
import { channelDomains, channels } from "@openmers/db"
import { eq } from "drizzle-orm"
import type { Platform } from "../../../platform"
import { type ShopOriginInput, shopOrigin } from "../../channels/shopOrigin"

export type SiteUrls = Pick<ShopOriginInput, "publicUrl" | "storefrontUrl">

async function channelOrigin(p: Pick<Platform, "db">, urls: SiteUrls, channelId: number) {
  const rows = await p.db
    .select({
      isDefault: channels.isDefault,
      domain: channelDomains.domain,
      isPrimary: channelDomains.isPrimary,
      secondaryMode: channelDomains.secondaryMode,
    })
    .from(channelDomains)
    .innerJoin(channels, eq(channels.id, channelDomains.channelId))
    .where(eq(channelDomains.channelId, channelId))
  return rows[0]
    ? shopOrigin({ isDefault: rows[0].isDefault, domains: rows }, urls)
    : (urls.storefrontUrl ?? urls.publicUrl)
}

/** A page of the shop, or `null` when the channel has no known address. */
export async function shopLink(
  p: Pick<Platform, "db">,
  urls: SiteUrls,
  channelId: number,
  path: string,
): Promise<URL | null> {
  const origin = await channelOrigin(p, urls, channelId)
  return origin ? new URL(path, origin) : null
}

/** An admin page. The API serves the admin, so its own address wins over the shop's domain. */
export async function adminLink(
  p: Pick<Platform, "db">,
  urls: SiteUrls,
  channelId: number,
  path: string,
): Promise<string> {
  const origin = urls.publicUrl ?? (await channelOrigin(p, urls, channelId))
  return origin ? new URL(path, origin).toString() : path
}
