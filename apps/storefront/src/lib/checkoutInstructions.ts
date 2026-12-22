import { formatPrice } from "./present"
import { formatShopDate } from "./shopDate"

export type InstructionsModel = {
  bankName: string | null
  accountName: string | null
  iban: string | null
  reference: string | null
  amountText: string | null
  expiresText: string | null
}

/** Bank-transfer `instructions` (the only pending method) → labelled strings. Unknown keys are ignored. */
export function toInstructionsModel(raw: Record<string, unknown>, lang: string): InstructionsModel {
  const string = (value: unknown) =>
    typeof value === "string" && value.trim().length > 0 ? value : null
  const amount = typeof raw.amount === "number" ? raw.amount : null
  const currency = typeof raw.currency === "string" ? raw.currency : null
  const expiresAt = typeof raw.expiresAt === "number" ? raw.expiresAt : null
  return {
    bankName: string(raw.bankName),
    accountName: string(raw.accountName),
    iban: string(raw.iban),
    reference: string(raw.reference),
    amountText: amount !== null && currency ? formatPrice(amount, currency, lang) : null,
    expiresText:
      expiresAt !== null
        ? formatShopDate(lang, { dateStyle: "medium", timeStyle: "short" }, expiresAt)
        : null,
  }
}
