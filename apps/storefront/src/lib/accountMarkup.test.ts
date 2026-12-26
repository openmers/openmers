import { readFileSync } from "node:fs"
import { describe, expect, it } from "vitest"

const file = ["templates/account.astro", "components/AccountSignUp.astro"]
  .map((path) => readFileSync(new URL(`../themes/default/${path}`, import.meta.url), "utf8"))
  .join("\n")

describe("account password inputs", () => {
  it("caps every password input at 128 characters", () => {
    const passwordInputs = file.match(/<Input[^>]*type="password"[^>]*>/g) ?? []
    expect(passwordInputs).toHaveLength(3)
    for (const input of passwordInputs) expect(input).toContain('maxlength="128"')
  })
})

describe("account orders empty state", () => {
  const ordersFile = readFileSync(
    new URL("../themes/default/templates/accountOrders.astro", import.meta.url),
    "utf8",
  )

  it("links to the storefront home with a Continue shopping link", () => {
    expect(ordersFile).toContain("href={buildPath({ lang }, defaultLang)}")
    expect(ordersFile).toContain("{m.continue_shopping()}")
  })
})
