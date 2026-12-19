import { describe, expect, it } from "vitest"
import { copyResponseCookies, visitorFrom } from "./visitor"

describe("visitorFrom", () => {
  it("maps forwarding headers, cookie and client address", () => {
    const headers = new Headers({
      cookie: "sid=1",
      "cf-connecting-ip": "1.1.1.1",
      "x-real-ip": "2.2.2.2",
      "x-forwarded-for": "3.3.3.3, 4.4.4.4",
      "x-forwarded-proto": "https",
    })
    expect(visitorFrom({ request: { headers }, clientAddress: "5.5.5.5" })).toEqual({
      cookie: "sid=1",
      clientAddress: "5.5.5.5",
      cfConnectingIp: "1.1.1.1",
      xRealIp: "2.2.2.2",
      xForwardedFor: "3.3.3.3, 4.4.4.4",
      proto: "https",
      responseCookies: [],
    })
  })

  it("uses null for absent headers and a missing client address", () => {
    const visitor = visitorFrom({ request: { headers: new Headers() } })
    expect(visitor.cookie).toBeNull()
    expect(visitor.clientAddress).toBeNull()
    expect(visitor.xForwardedFor).toBeNull()
  })
})

describe("copyResponseCookies", () => {
  it("appends every Set-Cookie separately", () => {
    const visitor = visitorFrom({ request: { headers: new Headers() } })
    visitor.responseCookies?.push("a=1; Path=/", "b=2; Path=/")
    const target = new Headers()
    copyResponseCookies(visitor, target)
    expect(target.getSetCookie()).toEqual(["a=1; Path=/", "b=2; Path=/"])
  })

  it("leaves headers untouched when the API set no cookies", () => {
    const target = new Headers()
    copyResponseCookies(
      { ...visitorFrom({ request: { headers: new Headers() } }), responseCookies: undefined },
      target,
    )
    expect(target.getSetCookie()).toEqual([])
  })
})
