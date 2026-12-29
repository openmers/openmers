import type { MarketingConsent } from "./accountConsent"
import type { AccountCreditEntry } from "./accountCredit"
import type { AccountKind } from "./accountRoutes"
import { ownValue } from "./ownValue"
import { formatShopDate } from "./shopDate"
import type { FavouriteModel } from "./wishlist"

// Presentation model for the account pages. Templates only print strings; unknown query codes map to
// `null` so no attacker-controlled text is ever echoed.

export type AccountCustomerModel = {
  displayName: string
  email: string
  firstName: string
  lastName: string
  /** `null` where the shop does not ask for it. */
  birthDate: string | null
  /** Customer row version the profile form sends back. */
  version: number
}

export type AccountProps = {
  lang: string
  defaultLang: string
  canonicalPath: string
  title: string
  description: string
  kind: AccountKind
  accountPath: string
  ordersPath: string
  addressesPath: string
  companyPath: string
  /** Quick order page; `null` where only shoppers buy. */
  quickOrderPath: string | null
  signInPath: string
  signUpPath: string
  forgotPath: string
  resetPath: string
  verifyPath: string
  /** The page depends on an e-mail the shop cannot send. */
  needsEmail: boolean
  statusMessage: string | null
  errorMessage: string | null
  /** Only rendered on the reset and verify pages (a hidden form field). */
  token: string
  /** Page to go back to after signing in. */
  next: string | null
  customer: AccountCustomerModel | null
  /** Saved favourites; `null` when the app is off, so the section is hidden. */
  favourites: FavouriteModel[] | null
  /** Formatted pending erasure date, or `null` when no request is pending. */
  deletionRequestedAt: string | null
  /** Formatted store credit balance, or `null` when the lookup failed. */
  storeCreditBalance: string | null
  /** Formatted store credit ledger rows, or `null` when the lookup failed or the app is off. */
  creditHistory: AccountCreditEntry[] | null
  /** Current marketing e-mail consent; `null` when the lookup failed, hiding the section. */
  consent: MarketingConsent | null
  /** Country of the shop, for a number without a country code. */
  country: string
}

const TITLES: Record<AccountKind, string> = {
  overview: "Your account",
  signIn: "Sign in",
  signUp: "Create account",
  forgot: "Reset password",
  reset: "Choose a new password",
  verify: "Verify your email",
}

export function accountTitle(kind: AccountKind): string {
  return TITLES[kind]
}

const STATUS_MESSAGES: Record<string, string> = {
  check_email: "Check your email for the next step.",
  signed_out: "You have been signed out.",
  password_reset: "Your password was reset. Please sign in.",
  email_verified: "Your email is verified. Please sign in.",
  deletion_requested: "Your account is scheduled for deletion.",
  deletion_cancelled: "Account deletion cancelled.",
  favourite_removed: "Favourite removed.",
  profile_updated: "Your details were saved.",
  password_changed: "Your password was changed. Other devices were signed out.",
  gift_card_redeemed: "Gift card redeemed. Your store credit balance is updated.",
  consent_updated: "Your preferences were saved.",
}

const ERROR_MESSAGES: Record<string, string> = {
  sign_in_failed: "Incorrect email or password.",
  invalid_email: "Enter a valid email address.",
  invalid_password: "Use at least 8 characters for the password.",
  invalid_phone: "Enter a valid phone number.",
  reset_failed: "This reset link is invalid or has expired.",
  verify_failed: "This verification link is invalid or has expired.",
  missing_token: "This link is missing its token.",
  password_change_failed: "Your current password is incorrect.",
  request_failed: "Something went wrong. Please try again in a moment.",
  gift_card_failed: "This gift card code is invalid or has already been used.",
  rate_limited: "Too many attempts, try again later.",
}

export function accountStatusMessage(code: string | null): string | null {
  if (!code) return null
  return ownValue(STATUS_MESSAGES, code) ?? null
}

export function accountErrorMessage(code: string | null): string | null {
  if (!code) return null
  return ownValue(ERROR_MESSAGES, code) ?? null
}

/** Dates render in the page language, always in the shop's time zone (server-side rendering has no visitor zone). */
export function formatDeletionDate(ms: number, lang: string): string {
  return formatShopDate(lang, { dateStyle: "medium" }, ms)
}

/** Profile from `shop.account.me` → the overview model; the name falls back to the e-mail. */
export function toCustomerModel(profile: {
  email: string
  firstName: string | null
  lastName: string | null
  birthDate?: string | null
  version: number
}): AccountCustomerModel {
  const name = [profile.firstName, profile.lastName].filter(Boolean).join(" ").trim()
  return {
    displayName: name || profile.email,
    email: profile.email,
    firstName: profile.firstName ?? "",
    lastName: profile.lastName ?? "",
    birthDate: profile.birthDate === undefined ? null : (profile.birthDate ?? ""),
    version: profile.version,
  }
}
