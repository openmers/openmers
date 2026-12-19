import { describe, expect, it } from "vitest"
import { accountPath, resolveAccountRoute } from "./accountRoutes"
import { accountErrorMessage, accountStatusMessage, formatDeletionDate } from "./accountView"

const INFO = { code: "default", type: "b2c" as const, defaultLang: "en", langs: ["en", "tr"] }

describe("account routes", () => {
  it("prefixes non-default languages and keeps the default prefix-less", () => {
    expect(accountPath("en", "en")).toBe("/account")
    expect(accountPath("tr", "en", "signIn")).toBe("/tr/account/sign-in")
    expect(accountPath("tr", "en", "reset")).toBe("/tr/account/reset")
  })

  it("resolves the language, redirecting the default prefix and 404ing an unknown one", () => {
    expect(resolveAccountRoute(undefined, INFO)).toEqual({ lang: "en" })
    expect(resolveAccountRoute("TR", INFO)).toEqual({ lang: "tr" })
    expect(resolveAccountRoute("en", INFO)).toEqual({ redirect: true })
    expect(resolveAccountRoute("xx", INFO)).toBeNull()
  })
})

describe("formatDeletionDate", () => {
  it("formats the request clock in the page language and UTC", () => {
    const ms = Date.UTC(2026, 0, 15, 12, 0, 0)
    expect(formatDeletionDate(ms, "en")).toBe("Jan 15, 2026")
    expect(formatDeletionDate(ms, "tr")).toContain("2026")
  })
})

it("account messages ignore keys inherited from Object.prototype", () => {
  expect(accountErrorMessage("sign_in_failed")).toContain("Incorrect")
  expect(accountErrorMessage("constructor") ?? accountStatusMessage("toString")).toBeNull()
})
