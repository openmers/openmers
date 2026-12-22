/**
 * The address visitors see, for canonical links, sitemaps and feeds. Astro's own URL says `localhost` on
 * Node unless every shop domain is listed at build time, and listing "any" makes it trust the client
 * address a visitor claims. The host is the one that picked the channel.
 */
export function siteOrigin(request: Request): string {
  const url = new URL(request.url)
  const host = request.headers.get("host")
  const https =
    url.protocol === "https:" || request.headers.get("x-forwarded-proto")?.split(",")[0] === "https"
  const origin = `${https ? "https" : "http"}://${host}`
  return host && URL.canParse(origin) ? new URL(origin).origin : url.origin
}
