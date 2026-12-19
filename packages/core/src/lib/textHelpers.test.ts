import { describe, expect, it } from "vitest"
import { errorReason } from "./errorReason"
import { parseJsonOr } from "./json"
import { escapeLike } from "./like"

describe("parseJsonOr", () => {
  it("parses valid JSON and falls back on corrupt JSON", () => {
    expect(parseJsonOr('{"a":1}', {})).toEqual({ a: 1 })
    const fallback = { empty: true }
    expect(parseJsonOr("{oops", fallback)).toBe(fallback)
  })
})

describe("escapeLike", () => {
  it("escapes %, _ and the escape character itself", () => {
    expect(escapeLike("a%b_c\\")).toBe("a\\%b\\_c\\\\")
    expect(escapeLike("plain")).toBe("plain")
  })
})

describe("errorReason", () => {
  it("keeps name and message, cut at 160 characters", () => {
    expect(errorReason(new TypeError("bad"))).toBe("TypeError: bad")
    const long = errorReason(new Error("x".repeat(500)))
    expect(long).toHaveLength(160)
    expect(long.startsWith("Error: xxx")).toBe(true)
  })

  it("names a non-Error throw without its value", () => {
    expect(errorReason("secret body")).toBe("non-error thrown")
    expect(errorReason({ message: "x" })).toBe("non-error thrown")
  })
})
