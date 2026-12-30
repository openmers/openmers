import {
  ACCOUNT_ERROR,
  type AccountActionContext,
  field,
  path,
  withError,
  withStatus,
} from "./account"
import type { ShopClient } from "./api"

const CONSENT_UPDATED = "consent_updated"

// Consent to marketing by mail, on WhatsApp and by SMS for the account overview.

export type MarketingConsent = Awaited<ReturnType<ShopClient["account"]["consent"]["get"]>>

/** What the customer agreed to, or `null` for a guest and when the lookup failed. */
export async function loadMarketingConsent(api: ShopClient): Promise<MarketingConsent | null> {
  try {
    return await api.account.consent.get()
  } catch {
    return null
  }
}

/** What the checkout still has to ask; a guest has no answer for mail and is not asked about their phone. */
export const marketingAsked = (consent: MarketingConsent | null) => ({
  marketingEmail: consent?.marketingEmail ?? null,
  asksWhatsapp: consent?.whatsapp?.granted === false,
  asksSms: consent?.sms?.granted === false,
})

/** A checkbox with a hidden `false` fallback: absent or any value other than `true` means opted out. */
export function consentChecked(formData: FormData): boolean {
  return field(formData, "marketingEmail") === "true"
}

export async function runSetConsent(
  formData: FormData,
  api: ShopClient,
  context: AccountActionContext,
): Promise<string> {
  const page = path(context, "overview")
  const said = (way: "whatsapp" | "sms") => ({
    granted: field(formData, way) === "true",
    phone: field(formData, `${way}Phone`).replace(/[\s().-]/g, ""),
  })
  const [whatsapp, sms] = [said("whatsapp"), said("sms")]
  if ([whatsapp, sms].some(({ granted, phone }) => granted && !/^\+\d{8,15}$/.test(phone)))
    return withError(page, ACCOUNT_ERROR.invalidPhone)
  try {
    await api.account.consent.set({ marketingEmail: consentChecked(formData) })
    // The form asks only about the ways the shop writes.
    if (formData.has("whatsapp")) await api.account.consent.setWhatsapp(whatsapp)
    if (formData.has("sms")) await api.account.consent.setSms(sms)
  } catch {
    return withError(page, ACCOUNT_ERROR.requestFailed)
  }
  return withStatus(page, CONSENT_UPDATED)
}
