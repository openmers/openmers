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

// Marketing e-mail consent for the account overview: reads the current flag and appends a new log row.

/** The current flag, or `null` when the lookup failed so the section stays hidden. */
export async function loadMarketingConsent(api: ShopClient): Promise<boolean | null> {
  try {
    const result = await api.account.consent.get()
    return result.marketingEmail
  } catch {
    return null
  }
}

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
  try {
    await api.account.consent.set({ marketingEmail: consentChecked(formData) })
  } catch {
    return withError(page, ACCOUNT_ERROR.requestFailed)
  }
  return withStatus(page, CONSENT_UPDATED)
}
