// `bank_transfer` notification: the account to pay into, sent when a checkout is reserved for a bank
// transfer. The order itself is placed (and confirmed by its own mail) once the money has arrived.

import { z } from "zod"
import { inEveryLanguage } from "../../../lib/locale"
import { formatPrice } from "../../../lib/money"
import { m } from "../../../paraglide/messages.js"
import type { NotificationLang, NotificationTypeDefinition } from "./registry"

export const bankTransferDataSchema = z.object({
  customerName: z.string(),
  amount: z.string(),
  accountName: z.string(),
  iban: z.string(),
  bankName: z.string().optional(),
  /** What the buyer writes on the transfer, so the merchant can match it. */
  reference: z.string(),
  /** Formatted day the reservation ends. */
  payBy: z.string(),
})

export type BankTransferData = z.infer<typeof bankTransferDataSchema>

const instructionsSchema = z.object({
  accountName: z.string().min(1),
  iban: z.string().min(1),
  bankName: z.string().nullish(),
  reference: z.string().min(1),
  amount: z.number().int(),
  currency: z.string(),
  expiresAt: z.number().int(),
})

/** `null` when the payment method's instructions are not those of a bank transfer. */
export function buildBankTransferData(
  source: { customerName: string; timezone: string; instructions: unknown },
  lang: NotificationLang,
): BankTransferData | null {
  const parsed = instructionsSchema.safeParse(source.instructions)
  if (!parsed.success) return null
  const { accountName, iban, bankName, reference, amount, currency, expiresAt } = parsed.data
  return {
    customerName: source.customerName,
    amount: formatPrice(amount, currency, lang),
    accountName,
    iban,
    ...(bankName ? { bankName } : {}),
    reference,
    payBy: new Intl.DateTimeFormat(lang, {
      dateStyle: "long",
      timeStyle: "short",
      timeZone: source.timezone,
    }).format(expiresAt),
  }
}

const defaultTemplates = inEveryLanguage((t) => ({
  subject: m.mail_how_to_pay_for_your_order({ amount: "{{ amount }}" }, t),
  html:
    `<p>${m.mail_hi({ customerName: "{{ customerName }}" }, t)}</p>` +
    `<p>${m.mail_your_items_are_reserved_until_send_to_this({ payBy: "{{ payBy }}", amount: "<strong>{{ amount }}</strong>" }, t)}</p>` +
    `<p>{{#if bankName}}${m.mail_bank({ bankName: "{{ bankName }}" }, t)}<br>{{/if}}` +
    `${m.mail_account_name({ accountName: "{{ accountName }}" }, t)}<br>` +
    `${m.mail_iban({ iban: "<strong>{{ iban }}</strong>" }, t)}<br>` +
    `${m.mail_reference({ reference: "<strong>{{ reference }}</strong>" }, t)}</p>` +
    `<p>${m.mail_we_confirm_your_order_by_e_mail_once({}, t)}</p>`,
  text:
    `${m.mail_hi({ customerName: "{{ customerName }}" }, t)}\n\n` +
    `${m.mail_your_items_are_reserved_until_send_to_this({ payBy: "{{ payBy }}", amount: "{{ amount }}" }, t)}\n\n` +
    `{{#if bankName}}${m.mail_bank({ bankName: "{{ bankName }}" }, t)}\n{{/if}}` +
    `${m.mail_account_name({ accountName: "{{ accountName }}" }, t)}\n` +
    `${m.mail_iban({ iban: "{{ iban }}" }, t)}\n` +
    `${m.mail_reference({ reference: "{{ reference }}" }, t)}\n\n` +
    `${m.mail_we_confirm_your_order_by_e_mail_once({}, t)}\n`,
}))

/** Data used by admin previews and test sends; satisfies `bankTransferDataSchema`. */
export const bankTransferSample: BankTransferData = {
  customerName: "Ada Lovelace",
  amount: "$45.00",
  accountName: "Sample Store",
  iban: "DE89370400440532013000",
  reference: "SAMPLE1001",
  payBy: "January 4, 2027 at 12:00 PM",
}

export const bankTransferType = {
  code: "bank_transfer",
  channels: ["email"] as const,
  dataSchema: bankTransferDataSchema,
  defaultTemplates,
  sample: bankTransferSample,
} satisfies NotificationTypeDefinition
