import { readFileSync } from "node:fs"
import { describe, expect, it } from "vitest"

const file = readFileSync(
  new URL("../themes/default/components/AccountGiftCard.astro", import.meta.url),
  "utf8",
)

describe("gift card code input", () => {
  it("caps the gift code input at the contract limit of 64 characters", () => {
    const input = file.match(/<input[^>]*name="code"[^>]*>/)?.[0] ?? ""
    expect(input).toContain('maxlength="64"')
  })
})
