export type RateLimitBucket =
  | "general"
  | "catalog"
  | "strict"
  | "adminLogin"
  | "apiKey"
  | "giftCardRedeem"
  | "blogComment"
  | "coupon"

const PREFIXES: readonly [string, RateLimitBucket][] = [
  ["giftCardRedeem:", "giftCardRedeem"],
  ["blogComment:", "blogComment"],
  ["coupon:", "coupon"],
  ["adminLogin:email:", "adminLogin"],
  ["customerLogin:email:", "adminLogin"],
  ["apiKey:", "apiKey"],
]

/**
 * Which budget a rate limit key draws from; both targets share this rule. One storefront page makes
 * several public catalog reads and many phones share one operator address, so `catalog` gets the largest
 * budget; the general `api` group a larger one; login, checkout, search and upload stay strict. Request keys are `channel:group:client`.
 */
export function rateLimitBucket(key: string): RateLimitBucket {
  const named = PREFIXES.find(([prefix]) => key.startsWith(prefix))
  if (named) return named[1]
  if (key.includes(":catalog:")) return "catalog"
  return key.includes(":api:") ? "general" : "strict"
}
