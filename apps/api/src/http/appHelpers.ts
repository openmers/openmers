import { type ChannelSnapshot, resolveRequestChannel } from "@openmers/core"

/** `Host`: a header on a real server, taken from the URL in `app.request` tests. */
export function hostOf(c: {
  req: { header(name: string): string | undefined; url: string }
}): string {
  return c.req.header("host") ?? new URL(c.req.url).host
}

/**
 * The storefront calls the shop API server to server and names the visitor's domain here; it selects
 * a channel only, which `x-openmers-channel` already lets any client do.
 */
export function shopHostOf(c: {
  req: { header(name: string): string | undefined; url: string; path: string }
}): string {
  const shopPath = c.req.path.startsWith("/rpc/shop/") || c.req.path.startsWith("/api/catalog/")
  return (shopPath && c.req.header("x-openmers-host")) || hostOf(c)
}

export function redirectUrl(requestUrl: string, to: string, https: boolean): string {
  const url = new URL(requestUrl)
  url.host = to
  url.protocol = https ? "https:" : url.protocol
  return url.toString()
}

/** Unknown domain/key throws `ChannelError`; mapped to 404 in the API (no fallback to default). */
export function resolveOrNull(input: {
  snapshot: ChannelSnapshot
  host: string
  channelHeader: string | null
}): ReturnType<typeof resolveRequestChannel> | null {
  try {
    return resolveRequestChannel(input)
  } catch {
    return null
  }
}
