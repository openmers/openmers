import { PaymentError } from "@openmers/core"
import { describe, expect, it } from "vitest"
import { configOf, readArgs } from "./args"

const BASE = { mode: "sandbox", apiKey: "k", secretKey: "s" }

describe("readArgs", () => {
  it("fills the defaults", () => {
    expect(readArgs(BASE)).toEqual({ ...BASE, locale: "tr", ip: "127.0.0.1", timeoutMs: 15_000 })
  })

  it("throws INVALID_INPUT without a mode and does not echo secrets", () => {
    let caught: unknown
    try {
      readArgs({ apiKey: "key-123", secretKey: "secret-456" })
    } catch (error) {
      caught = error
    }
    expect(caught).toBeInstanceOf(PaymentError)
    expect((caught as PaymentError).code).toBe("INVALID_INPUT")
    expect((caught as PaymentError).message).not.toMatch(/key-123|secret-456/)
  })

  it("rejects an unknown mode, empty keys and an out-of-range timeout", () => {
    for (const args of [
      { ...BASE, mode: "prod" },
      { ...BASE, apiKey: "" },
      { ...BASE, timeoutMs: 999 },
      { ...BASE, timeoutMs: 60_001 },
    ]) {
      expect(() => readArgs(args)).toThrow(PaymentError)
    }
  })
})

describe("configOf", () => {
  it("picks the base URL from the mode", () => {
    const doFetch = async () => new Response("")
    expect(configOf(readArgs({ ...BASE, mode: "live" }), doFetch).baseUrl).toContain(
      "api.iyzipay.com",
    )
    expect(configOf(readArgs(BASE), doFetch).baseUrl).toContain("sandbox-api.iyzipay.com")
  })
})
