import { describe, expect, it } from "vitest"
import {
  GIFT_CARD_ALPHABET,
  generateGiftCardCode,
  giftCardLast4,
  isGiftCardCode,
  normalizeGiftCardCode,
} from "./codes"

describe("gift card codes", () => {
  it("generates XXXX-XXXX-XXXX-XXXX from the alphabet only", () => {
    for (let i = 0; i < 50; i++) {
      const code = generateGiftCardCode()
      expect(code).toMatch(/^[A-Z0-9]{4}(-[A-Z0-9]{4}){3}$/)
      for (const ch of code.replaceAll("-", "")) expect(GIFT_CARD_ALPHABET).toContain(ch)
      expect(isGiftCardCode(normalizeGiftCardCode(code))).toBe(true)
    }
  })

  it("normalizes by stripping dashes and whitespace and uppercasing", () => {
    expect(normalizeGiftCardCode(" abcd-efgh\tjkmn - pqrs ")).toBe("ABCDEFGHJKMNPQRS")
  })

  it("rejects ambiguous symbols and wrong lengths", () => {
    const valid = "ABCDEFGHJKMNPQRS"
    expect(isGiftCardCode(valid)).toBe(true)
    for (const bad of ["O", "0", "I", "1", "L"]) {
      expect(isGiftCardCode(bad + valid.slice(1))).toBe(false)
    }
    expect(isGiftCardCode(valid.slice(1))).toBe(false)
    expect(isGiftCardCode(`${valid}A`)).toBe(false)
    expect(isGiftCardCode("abcdefghjkmnpqrs")).toBe(false)
  })

  it("takes the last four characters", () => {
    expect(giftCardLast4("ABCDEFGHJKMNPQRS")).toBe("PQRS")
  })
})
