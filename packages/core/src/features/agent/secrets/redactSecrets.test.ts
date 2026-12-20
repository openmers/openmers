import { describe, expect, it } from "vitest"
import { redactSecrets } from "./redactSecrets"

describe("redactSecrets", () => {
  it("masks a machine API key but keeps its short display prefix", () => {
    const raw = `omk_live_${"a1".repeat(24)}`
    expect(redactSecrets(`{"key":"${raw}","display":"omk_live_a1a"}`)).toBe(
      '{"key":"[redacted]","display":"omk_live_a1a"}',
    )
  })

  it("masks access tokens, webhook secrets and JWTs", () => {
    const jwt = "eyJhbGciOiJIUzI1NiJ9.eyJzdWIiOiIxIn0.c2lnbmF0dXJlLXZhbHVl"
    expect(redactSecrets(`a oma_${"x".repeat(20)} b whsec_${"Y9".repeat(10)} c ${jwt} d`)).toBe(
      "a [redacted] b [redacted] c [redacted] d",
    )
    expect(redactSecrets("oma_short whsec_short")).toBe("oma_short whsec_short")
  })

  it("masks quoted JSON secret values and keeps the JSON valid", () => {
    const out = redactSecrets(
      JSON.stringify({ token: "abc def", accessToken: 'q"uote', name: "Ada", tokenCount: 3 }),
    )
    expect(JSON.parse(out)).toEqual({
      token: "[redacted]",
      accessToken: "[redacted]",
      name: "Ada",
      tokenCount: 3,
    })
  })
})
