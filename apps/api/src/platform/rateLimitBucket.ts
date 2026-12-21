export type RateLimitBucket =
  | "general"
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
 * several reads of the general `api` group, so it gets a larger budget; login, checkout, search and
 * upload stay strict. Request keys are `channel:group:client`.
 */
export function rateLimitBucket(key: string): RateLimitBucket {
  const named = PREFIXES.find(([prefix]) => key.startsWith(prefix))
  if (named) return named[1]
  return key.includes(":api:") ? "general" : "strict"
}
