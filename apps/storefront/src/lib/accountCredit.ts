import { formatDeletionDate } from "./accountView"
import type { createShopApi } from "./api"
import { formatPrice } from "./present"

export type AccountCreditEntry = { date: string; amount: string; reason: string }

export type AccountCreditLedgerRow = {
  amount: number
  currency: string
  reason: string
  createdAt: number
}

/** Present ledger rows as locale-formatted strings; amounts keep their sign. */
export function toCreditHistoryModel(
  entries: AccountCreditLedgerRow[],
  lang: string,
): AccountCreditEntry[] {
  return entries.map((entry) => ({
    date: formatDeletionDate(entry.createdAt, lang),
    amount: formatPrice(entry.amount, entry.currency, lang),
    reason: entry.reason,
  }))
}

/** Balance and ledger history for the account overview; each call degrades to null on failure. */
export async function loadAccountCredit(api: ReturnType<typeof createShopApi>, lang: string) {
  let credit: { balance: number; currency: string } | null = null
  try {
    credit = await api.account.credit.get({})
  } catch {
    credit = null
  }
  let creditHistory: AccountCreditEntry[] | null = null
  try {
    const history = await api.account.credit.history({})
    creditHistory = toCreditHistoryModel(history.entries, lang)
  } catch {
    creditHistory = null
  }
  return { credit, creditHistory }
}
