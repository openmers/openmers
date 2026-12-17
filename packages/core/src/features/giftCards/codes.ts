import { hashToken, webCryptoRandomBytes } from "../ids"

// 16 characters from 32 unambiguous symbols (no O/0, I/1, L); 80 bits of entropy.
export const GIFT_CARD_CODE_LENGTH = 16
export const GIFT_CARD_ALPHABET = "ABCDEFGHJKMNPQRSTUVWXYZ23456789"

const CODE_SHAPE = new RegExp(`^[${GIFT_CARD_ALPHABET}]{${GIFT_CARD_CODE_LENGTH}}$`)

/** Plain code for one new gift card, grouped `XXXX-XXXX-XXXX-XXXX`. */
export function generateGiftCardCode(): string {
  const limit = 256 - (256 % GIFT_CARD_ALPHABET.length)
  let body = ""
  while (body.length < GIFT_CARD_CODE_LENGTH) {
    for (const byte of webCryptoRandomBytes(32)) {
      if (byte >= limit) continue
      body += GIFT_CARD_ALPHABET[byte % GIFT_CARD_ALPHABET.length]
      if (body.length === GIFT_CARD_CODE_LENGTH) break
    }
  }
  return body.match(/.{1,4}/g)?.join("-") ?? body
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
