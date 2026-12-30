import type { CheckoutProps } from "./checkoutView"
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

/** The page after an order that still waits for its money: how to pay, and no form. */
export const pendingProps = (
  result: { instructions: Record<string, unknown>; emailed: boolean },
  lang: string,
) =>
  ({
    idempotencyKey: "",
    errorMessage: null,
    fieldErrors: {},
    checkout: null,
    edit: null,
    savedAddresses: [],
    signInPath: null,
    state: "pending",
    instructions: toInstructionsModel(result.instructions, lang),
    emailed: result.emailed,
    appFields: [],
    appAnswers: {},
    approval: "none",
    kept: null,
    phoneCode: null,
    refusedField: null,
    marketingEmail: null,
    asksWhatsapp: false,
    offersTelegram: false,
    wantsNews: false,
    billingSaved: false,
    tip: null,
  }) satisfies Partial<CheckoutProps>
