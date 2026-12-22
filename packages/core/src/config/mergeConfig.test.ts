import { describe, expect, it } from "vitest"
import { z } from "zod"
import { STORE_DEFAULTS } from "./defaults"
import { mergeConfig } from "./mergeConfig"
import type { StoreConfig } from "./types"
import { validateConfig } from "./validateConfig"

const email = {
  env: "MAIL_KEY",
  expects: "a key",
  create: () => ({ send: async () => ({ providerId: "1" }) }),
}

describe("mergeConfig", () => {
  it("an empty store config keeps every default", () => {
    expect(mergeConfig(STORE_DEFAULTS)).toEqual(STORE_DEFAULTS)
  })

  it("arrays are replaced, never appended", () => {
    const merged = mergeConfig(STORE_DEFAULTS, {
      email: [email],
      images: { widths: [200, 400] },
    })
    expect(merged.email).toEqual([email])
    expect(merged.images.widths).toEqual([200, 400])
  })

  it("nested objects merge one level: a given key replaces the whole nested value", () => {
    const defaults: StoreConfig = {
      ...STORE_DEFAULTS,
      customFields: { product: { warrantyMonths: z.number() } },
    }
    const merged = mergeConfig(defaults, {
      customFields: { product: { dealerCode: z.string() } },
    })
    expect(Object.keys(merged.customFields.product ?? {})).toEqual(["dealerCode"])
  })

  it("keeps an unknown key for validation to refuse", () => {
    const typo = { payment: [] } as object
    expect(() => validateConfig(mergeConfig(STORE_DEFAULTS, typo))).toThrow(/"payment"/)
  })

  it("does not mutate the defaults", () => {
    const before = structuredClone(STORE_DEFAULTS)
    mergeConfig(STORE_DEFAULTS, { images: { widths: [1] } })
    expect(STORE_DEFAULTS).toEqual(before)
  })
})
