import { describe, expect, it } from "vitest"
import { MIN_PASSWORD } from "./accountHints"
import { MAX_PASSWORD, passwordLengthError } from "./accountPassword"

describe("passwordLengthError", () => {
  it.each([
    [0, true],
    [MIN_PASSWORD - 1, true],
    [MIN_PASSWORD, false],
    [MAX_PASSWORD, false],
    [MAX_PASSWORD + 1, true],
  ])("length %i → %s", (length, error) => {
    expect(passwordLengthError("x".repeat(length))).toBe(error)
  })
})
