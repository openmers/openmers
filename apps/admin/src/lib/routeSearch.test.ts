import { describe, expect, it } from "vitest"
import { Route as AppRoute } from "../routes/_app"
import { Route as LoginRoute } from "../routes/login"

// Kept outside `routes/` so the router plugin does not pick this file up as a route.
type Parse = (search: Record<string, unknown>) => unknown
const parseLogin = LoginRoute.options.validateSearch as Parse
const parseApp = AppRoute.options.validateSearch as Parse

describe("login validateSearch", () => {
  it("keeps same-app redirect paths", () => {
    expect(parseLogin({ redirect: "/orders?x=1" })).toEqual({ redirect: "/orders?x=1" })
  })

  it("drops unsafe or non-string redirects", () => {
    for (const redirect of [
      "//evil.example",
      "https://evil.example",
      "/\\evil.example",
      "/\t/evil.example",
      "orders",
      42,
      ["/orders"],
      undefined,
    ]) {
      expect(parseLogin({ redirect })).toEqual({})
    }
  })
})

describe("_app validateSearch", () => {
  it("accepts only 1 and '1' as embedded", () => {
    expect(parseApp({ embedded: 1 })).toEqual({ embedded: 1 })
    expect(parseApp({ embedded: "1" })).toEqual({ embedded: 1 })
    for (const embedded of ["true", 2, undefined]) {
      expect(parseApp({ embedded })).toEqual({})
    }
  })
})
