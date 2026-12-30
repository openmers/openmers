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

// Consent to marketing by mail, on WhatsApp and on Telegram for the account overview.

export type MarketingConsent = Awaited<ReturnType<ShopClient["account"]["consent"]["get"]>>

/** What the customer agreed to, or `null` for a guest and when the lookup failed. */
export async function loadMarketingConsent(api: ShopClient): Promise<MarketingConsent | null> {
  try {
    return await api.account.consent.get()
  } catch {
    return null
  }
}

/** What the checkout still has to ask; order messages on Telegram where the shop has a bot. A guest has no answer for mail and is not asked about WhatsApp. */
export const marketingAsked = (consent: MarketingConsent | null, offersTelegram: boolean) => ({
  offersTelegram,
  marketingEmail: consent?.marketingEmail ?? null,
  asksWhatsapp: consent?.whatsapp?.granted === false,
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
  const phone = field(formData, "whatsappPhone").replace(/[\s().-]/g, "")
  const granted = field(formData, "whatsapp") === "true"
  if (granted && !/^\+\d{8,15}$/.test(phone)) return withError(page, ACCOUNT_ERROR.invalidPhone)
  try {
    await api.account.consent.set({ marketingEmail: consentChecked(formData) })
    // The form asks about WhatsApp only where the shop writes there.
    if (formData.has("whatsapp")) await api.account.consent.setWhatsapp({ granted, phone })
    // It is turned on in Telegram, so the form only turns it off.
    if (formData.has("telegram") && field(formData, "telegram") !== "true")
      await api.account.consent.stopTelegram()
  } catch {
    return withError(page, ACCOUNT_ERROR.requestFailed)
  }
  return withStatus(page, CONSENT_UPDATED)
}
