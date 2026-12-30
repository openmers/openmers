import { describe, expect, it, vi } from "vitest"
import { consentChecked, loadMarketingConsent, runSetConsent } from "./accountConsent"
import type { ShopClient } from "./api"

const EN = { lang: "en", defaultLang: "en" }

function form(entries: Record<string, string>): FormData {
  const data = new FormData()
  for (const [key, value] of Object.entries(entries)) data.set(key, value)
  return data
}

type Fake = ReturnType<typeof vi.fn>
function fakeClient(consent: { get: Fake; set: Fake; setWhatsapp?: Fake; setSms?: Fake }) {
  return { account: { consent } } as unknown as ShopClient
}

describe("account marketing consent", () => {
  it("reads the current flag and hides on failure", async () => {
    const consent = { marketingEmail: true, whatsapp: null }
    const get = vi.fn().mockResolvedValue(consent)
    expect(await loadMarketingConsent(fakeClient({ get, set: vi.fn() }))).toEqual(consent)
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

  it("saves the answer about SMS", async () => {
    const [set, setSms] = [vi.fn(), vi.fn()]
    const client = fakeClient({ get: vi.fn(), set, setSms })
    await runSetConsent(form({ sms: "true", smsPhone: "+90 555 111 22 33" }), client, EN)
    expect(setSms).toHaveBeenLastCalledWith({ granted: true, phone: "+905551112233" })
  })

  it("saves the WhatsApp answer only where it was asked, with a whole number", async () => {
    const [set, setWhatsapp] = [vi.fn(), vi.fn()]
    const client = fakeClient({ get: vi.fn(), set, setWhatsapp })
    await runSetConsent(form({ marketingEmail: "true" }), client, EN)
    expect(setWhatsapp).not.toHaveBeenCalled()
    const yes = { whatsapp: "true", whatsappPhone: "+90 555 111 22 33" }
    await runSetConsent(form(yes), client, EN)
    expect(setWhatsapp).toHaveBeenLastCalledWith({ granted: true, phone: "+905551112233" })
    set.mockClear()
    expect(await runSetConsent(form({ ...yes, whatsappPhone: "555" }), client, EN)).toBe(
      "/account?error=invalid_phone",
    )
    expect(set).not.toHaveBeenCalled()
  })
})
