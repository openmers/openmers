import { describe, expect, it } from "vitest"
import { passwordHint } from "./accountHints"

describe("passwordHint", () => {
  it("reports the minimum password length", () => {
    expect(passwordHint()).toBe("At least 8 characters")
  })
})
