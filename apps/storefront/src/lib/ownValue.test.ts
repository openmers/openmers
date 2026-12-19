import { describe, expect, it } from "vitest"
import { ownValue } from "./ownValue"

describe("ownValue", () => {
  const messages: Record<string, string> = { invalid: "Invalid link" }

  it("returns own keys", () => {
    expect(ownValue(messages, "invalid")).toBe("Invalid link")
  })

  it.each(["__proto__", "constructor", "toString", "hasOwnProperty", "missing"])(
    "ignores %j",
    (key) => {
      expect(ownValue(messages, key)).toBeUndefined()
    },
  )
})
