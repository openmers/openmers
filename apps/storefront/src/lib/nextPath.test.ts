import { expect, it } from "vitest"
import { safeNextPath, signInTo } from "./nextPath"

it("keeps a path of this shop with its query", () => {
  expect(safeNextPath("/account/orders/ord_1?x=1")).toBe("/account/orders/ord_1?x=1")
  expect(signInTo("/account/sign-in", "/checkout?a=1")).toBe(
    "/account/sign-in?next=%2Fcheckout%3Fa%3D1",
  )
})

it.each([
  "//evil.example",
  "/\\evil.example",
  "/\t/evil.example",
  "/.//evil.example",
  "https://evil.example",
  "javascript:alert(1)",
  "",
  null,
])("drops %j", (value) => {
  expect(safeNextPath(value)).toBeNull()
})
