import { readFileSync } from "node:fs"
import { describe, expect, it } from "vitest"

const file = readFileSync(
  new URL("../themes/default/templates/account.astro", import.meta.url),
  "utf8",
)

describe("account password inputs", () => {
  it("caps every password input at 128 characters", () => {
    const passwordInputs = file.match(/<input[^>]*type="password"[^>]*>/g) ?? []
    expect(passwordInputs).toHaveLength(3)
    for (const input of passwordInputs) expect(input).toContain('maxlength="128"')
  })
})
