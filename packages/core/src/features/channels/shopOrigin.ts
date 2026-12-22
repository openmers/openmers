import { normalizeHost } from "./resolveChannel"

type ShopChannel = {
  isDefault?: boolean
  domains: readonly { domain: string; isPrimary: boolean; secondaryMode: string | null }[]
}

export type ShopOriginInput = {
  /** Host the shopper is on; used only when it is one of the channel's own domains. */
  host?: string | null
  /** `OPENMERS_STOREFRONT_URL`: set when the shop has another address than the API. */
  storefrontUrl?: string
  /** `OPENMERS_PUBLIC_URL`: the API's address, and the shop's too when one process serves both. */
  publicUrl?: string
}

/** Names no certificate covers: the configured address knows how they are really reached. */
const isLocal = (host: string) =>
  host === "localhost" || host.endsWith(".localhost") || /^[\d.]+$/.test(host) || host.includes("[")

/**
 * Where shoppers of this channel find the shop, for links that leave it: payment returns, account
 * e-mails, the admin's preview. The domain they are on wins, then the configured address for the
 * default channel, then the primary domain. A bare request header never decides (link poisoning).
 */
export function shopOrigin(channel: ShopChannel, input: ShopOriginInput): string | undefined {
  const address = (url: string | undefined) => (url ? new URL(url) : undefined)
  const api = address(input.publicUrl)
  const shop = address(input.storefrontUrl) ?? api
  // With two addresses the API's own is no shop, even when setup was opened there first.
  const apiHost = api && api.hostname !== shop?.hostname ? api.hostname : undefined
  const at = (domain: string | undefined) => {
    if (!domain || domain === apiHost || isLocal(domain)) return undefined
    // The configured address also knows the scheme and the port, which a domain row does not.
    return domain === shop?.hostname ? shop.origin : `https://${domain}`
  }
  const host = input.host ? normalizeHost(input.host) : undefined
  const own = channel.domains.find((d) => d.domain === host && d.secondaryMode !== "redirect")
  const primary = at(channel.domains.find((d) => d.isPrimary)?.domain)
  return at(own?.domain) ?? (channel.isDefault ? shop?.origin : primary) ?? primary ?? shop?.origin
}
