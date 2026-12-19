import { describe, expect, it } from "vitest"
import { forwardSetCookies } from "./cookies"

function forward(cookies: string[], https: boolean): string[] {
  const from = new Headers()
  for (const c of cookies) from.append("set-cookie", c)
  const to = new Headers()
  forwardSetCookies(from, to, https)
  return to.getSetCookie()
}

describe("forwardSetCookies", () => {
  it("appends Secure exactly once on HTTPS", () => {
    expect(forward(["a=1; HttpOnly", "b=2; Path=/; secure", "c=3;Secure"], true)).toEqual([
      "a=1; HttpOnly; Secure",
      "b=2; Path=/; secure",
      "c=3;Secure",
    ])
  })

  it("copies cookies unchanged on HTTP and ignores a missing target", () => {
    expect(forward(["a=1; HttpOnly"], false)).toEqual(["a=1; HttpOnly"])
    expect(() =>
      forwardSetCookies(new Headers({ "set-cookie": "a=1" }), undefined, true),
    ).not.toThrow()
  })
})
