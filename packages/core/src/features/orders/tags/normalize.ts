import { OrderTagError } from "./types"

export const ORDER_TAG_MAX_LENGTH = 64
/** `07-siparis`: at most 20 tags per order. */
export const ORDER_TAG_LIMIT = 20

/** Trim + lowercase; 1..64 characters. */
export function normalizeOrderTag(value: string): string {
  const tag = value.trim().toLowerCase()
  if (tag.length < 1 || tag.length > ORDER_TAG_MAX_LENGTH) {
    throw new OrderTagError("INVALID_INPUT", "tag must be 1..64 characters")
  }
  return tag
}
