export type TermsAccount = {
  approved: boolean
  /** Net days, e.g. 30; null when no terms are defined. */
  termDays: number | null
  overdueCount: number
  /** What may still be owed and what this order adds; absent without a limit. */
  credit?: { left: number; order: number }
}

export type TermsEligibility =
  | { ok: true }
  | { ok: false; reason: "NOT_APPROVED" | "NO_TERMS" | "OVERDUE" | "OVER_LIMIT" }

/** Pay-by-invoice needs an approved account, defined terms, no overdue invoice and room under its limit. */
export function termsEligibility(account: TermsAccount): TermsEligibility {
  if (!account.approved) return { ok: false, reason: "NOT_APPROVED" }
  if (!account.termDays || account.termDays <= 0) return { ok: false, reason: "NO_TERMS" }
  if (account.overdueCount > 0) return { ok: false, reason: "OVERDUE" }
  if (account.credit && account.credit.order > account.credit.left) {
    return { ok: false, reason: "OVER_LIMIT" }
  }
  return { ok: true }
}
