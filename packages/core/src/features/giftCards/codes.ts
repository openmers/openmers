import { hashToken, webCryptoRandomBytes } from "../ids"

// 16 characters from 32 unambiguous symbols (no O/0, I/1, L); 80 bits of entropy.
export const GIFT_CARD_CODE_LENGTH = 16
export const GIFT_CARD_ALPHABET = "ABCDEFGHJKMNPQRSTUVWXYZ23456789"

const CODE_SHAPE = new RegExp(`^[${GIFT_CARD_ALPHABET}]{${GIFT_CARD_CODE_LENGTH}}$`)

/** Symbols from random bytes without bias; bytes past the last whole alphabet are skipped. */
function symbols(bytes: Uint8Array): string {
  const limit = 256 - (256 % GIFT_CARD_ALPHABET.length)
  let out = ""
  for (const byte of bytes)
    if (byte < limit) out += GIFT_CARD_ALPHABET[byte % GIFT_CARD_ALPHABET.length]
  return out
}

const grouped = (body: string) =>
  (body.slice(0, GIFT_CARD_CODE_LENGTH).match(/.{4}/g) ?? []).join("-")

/** Plain code for one new gift card, grouped `XXXX-XXXX-XXXX-XXXX`. */
export function generateGiftCardCode(): string {
  let body = ""
  while (body.length < GIFT_CARD_CODE_LENGTH) body += symbols(webCryptoRandomBytes(32))
  return grouped(body)
}

/** Code of one bought card. Derived, so the buyer can read it again though only its hash is stored. */
export type GiftCardCodes = (orderLinePublicId: string, position: number) => Promise<string>

export function createGiftCardCodes(secret: string): GiftCardCodes {
  if (secret.length === 0) throw new RangeError("secret cannot be empty")
  const encoder = new TextEncoder()
  const key = crypto.subtle.importKey(
    "raw",
    encoder.encode(`gift-card:${secret}`),
    { name: "HMAC", hash: "SHA-256" },
    false,
    ["sign"],
  )
  return async (orderLinePublicId, position) => {
    let body = ""
    for (let round = 0; body.length < GIFT_CARD_CODE_LENGTH; round++) {
      const data = encoder.encode(`${orderLinePublicId}:${position}:${round}`)
      body += symbols(new Uint8Array(await crypto.subtle.sign("HMAC", await key, data)))
    }
    return grouped(body)
  }
}

/** Uppercase, whitespace and dashes removed: the canonical form that gets hashed. */
export function normalizeGiftCardCode(code: string): string {
  return code.replace(/[\s-]+/g, "").toUpperCase()
}

export function isGiftCardCode(value: string): boolean {
  return CODE_SHAPE.test(value)
}

/** SHA-256 hex of the normalized code; only this digest is stored. */
export function hashGiftCardCode(normalized: string): Promise<string> {
  return hashToken(normalized)
}

export function giftCardLast4(normalized: string): string {
  return normalized.slice(-4)
}
