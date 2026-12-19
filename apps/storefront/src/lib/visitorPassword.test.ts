import { describe, expect, it } from "vitest"
import { MIN_PASSWORD } from "./accountHints"
import { MAX_PASSWORD, passwordLengthError } from "./accountPassword"
import { ownValue } from "./ownValue"
import { copyResponseCookies, visitorFrom } from "./visitor"

describe("passwordLengthError", () => {
  it("accepts the inclusive bounds and rejects outside them", () => {
    expect(passwordLengthError("a".repeat(MIN_PASSWORD - 1))).toBe(true)
    expect(passwordLengthError("a".repeat(MIN_PASSWORD))).toBe(false)
    expect(passwordLengthError("a".repeat(MAX_PASSWORD))).toBe(false)
    expect(passwordLengthError("a".repeat(MAX_PASSWORD + 1))).toBe(true)
  })
})

describe("ownValue", () => {
  it("ignores inherited keys", () => {
    expect(ownValue({ a: 1 }, "a")).toBe(1)
    expect(ownValue({ a: 1 }, "toString")).toBeUndefined()
  })
})

describe("visitor mapping", () => {
  it("maps forwarding headers and copies response cookies", () => {
    const headers = new Headers({ cookie: "a=1", "x-real-ip": "1.2.3.4" })
    const visitor = visitorFrom({ request: { headers } })
    expect(visitor).toMatchObject({
      cookie: "a=1",
      xRealIp: "1.2.3.4",
      clientAddress: null,
      proto: null,
    })
    visitor.responseCookies = ["s=1", "t=2"]
    const target = new Headers()
    copyResponseCookies(visitor, target)
    expect(target.getSetCookie()).toEqual(["s=1", "t=2"])
  })
})
