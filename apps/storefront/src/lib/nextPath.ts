// Where a shopper goes back to after signing in. The value travels in the address, so only a path of
// this very shop is accepted: anything a browser could read as another site is dropped.

export function safeNextPath(value: unknown): string | null {
  if (typeof value !== "string" || !value.startsWith("/") || value.length > 500) return null
  try {
    const url = new URL(value, "https://shop.invalid")
    const same = url.origin === "https://shop.invalid" && !url.pathname.startsWith("//")
    return same ? `${url.pathname}${url.search}` : null
  } catch {
    return null
  }
}

/** The sign-in page address that leads back to `next`. */
export function signInTo(signInPath: string, next: string): string {
  return `${signInPath}?next=${encodeURIComponent(next)}`
}

/** Adds `next` to an address that already has a query. */
export function keepNext(location: string, next: string | null): string {
  return next ? `${location}&next=${encodeURIComponent(next)}` : location
}
