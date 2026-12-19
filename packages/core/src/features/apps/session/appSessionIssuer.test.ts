import { describe, expect, it } from "vitest"
import { AppError } from "../types"
import { appSessionIssuer } from "./appSessionIssuer"

const channel = { domains: [{ domain: "shop.test", isPrimary: true }] }

describe("appSessionIssuer", () => {
  it("uses the public URL origin, else the primary domain", () => {
    expect(appSessionIssuer({ publicUrl: "https://a.test/x", channel })).toBe("https://a.test")
    expect(appSessionIssuer({ channel })).toBe("https://shop.test")
  })

  it("rejects a malformed public URL with INVALID_APP_SESSION", () => {
    const run = () => appSessionIssuer({ publicUrl: "not a url", channel })
    expect(run).toThrow(AppError)
    expect(run).toThrow(expect.objectContaining({ code: "INVALID_APP_SESSION" }))
  })
})
