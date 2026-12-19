import { describe, expect, it } from "vitest"
import { CART_COOKIE, readCookie } from "./cartToken"

describe("readCookie", () => {
  it("decodes a percent-encoded value and ignores other cookies", () => {
    const headers = new Headers({ cookie: `other=1; ${CART_COOKIE}=cart%5F1.sig` })
    expect(readCookie(headers, CART_COOKIE)).toBe("cart_1.sig")
    expect(readCookie(headers, "missing")).toBeNull()
  })

  it("returns null for a malformed percent-encoded value", () => {
    const headers = new Headers({ cookie: `${CART_COOKIE}=%E0%A4%A` })
    expect(readCookie(headers, CART_COOKIE)).toBeNull()
  })
})
