import { describe, expect, it, vi } from "vitest"
import { consentChecked, loadMarketingConsent, runSetConsent } from "./accountConsent"
import type { ShopClient } from "./api"

const EN = { lang: "en", defaultLang: "en" }

function form(entries: Record<string, string>): FormData {
  const data = new FormData()
  for (const [key, value] of Object.entries(entries)) data.set(key, value)
  return data
}

function fakeClient(consent: { get: ReturnType<typeof vi.fn>; set: ReturnType<typeof vi.fn> }) {
  return { account: { consent } } as unknown as ShopClient
}

describe("account marketing consent", () => {
  it("reads the current flag and hides on failure", async () => {
    const get = vi.fn().mockResolvedValue({ marketingEmail: true })
    expect(await loadMarketingConsent(fakeClient({ get, set: vi.fn() }))).toBe(true)
    get.mockRejectedValue(new Error("boom"))
    expect(await loadMarketingConsent(fakeClient({ get, set: vi.fn() }))).toBeNull()
  })

  it("reads the checkbox fallback: only the literal `true` opts in", () => {
    expect(consentChecked(form({ marketingEmail: "false" }))).toBe(false)
    expect(consentChecked(form({ marketingEmail: "true" }))).toBe(true)
    expect(consentChecked(form({}))).toBe(false)
  })

  it("saves both directions and maps a failure to a fixed error code", async () => {
    const set = vi.fn().mockResolvedValue({ marketingEmail: true })
    const client = fakeClient({ get: vi.fn(), set })
    expect(await runSetConsent(form({}), client, EN)).toBe("/account?status=consent_updated")
    expect(set).toHaveBeenLastCalledWith({ marketingEmail: false })
    expect(await runSetConsent(form({ marketingEmail: "true" }), client, EN)).toBe(
      "/account?status=consent_updated",
    )
    expect(set).toHaveBeenLastCalledWith({ marketingEmail: true })

    set.mockRejectedValue(new Error("boom"))
    expect(await runSetConsent(form({ marketingEmail: "false" }), client, EN)).toBe(
      "/account?error=request_failed",
    )
  })
})
