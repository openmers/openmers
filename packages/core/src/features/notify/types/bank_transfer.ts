// `bank_transfer` notification: the account to pay into, sent when a checkout is reserved for a bank
// transfer. The order itself is placed (and confirmed by its own mail) once the money has arrived.
import { z } from "zod"
import { formatPrice } from "../../../lib/money"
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

const LOCALES: Record<NotificationLang, string> = { en: "en-US", tr: "tr-TR" }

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
    amount: formatPrice(amount, currency, LOCALES[lang]),
    accountName,
    iban,
    ...(bankName ? { bankName } : {}),
    reference,
    payBy: new Intl.DateTimeFormat(LOCALES[lang], {
      dateStyle: "long",
      timeStyle: "short",
      timeZone: source.timezone,
    }).format(expiresAt),
  }
}

const en = {
  subject: "How to pay for your order: {{ amount }}",
  html:
    "<p>Hi {{ customerName }},</p>" +
    "<p>Your items are reserved until {{ payBy }}. Send <strong>{{ amount }}</strong> to this " +
    "account and write the reference on the transfer:</p>" +
    "<p>{{#if bankName}}Bank: {{ bankName }}<br>{{/if}}" +
    "Account name: {{ accountName }}<br>" +
    "IBAN: <strong>{{ iban }}</strong><br>" +
    "Reference: <strong>{{ reference }}</strong></p>" +
    "<p>We confirm your order by e-mail once the payment arrives.</p>",
  text:
    "Hi {{ customerName }},\n\n" +
    "Your items are reserved until {{ payBy }}. Send {{ amount }} to this account and write the " +
    "reference on the transfer:\n\n" +
    "{{#if bankName}}Bank: {{ bankName }}\n{{/if}}" +
    "Account name: {{ accountName }}\nIBAN: {{ iban }}\nReference: {{ reference }}\n\n" +
    "We confirm your order by e-mail once the payment arrives.\n",
}

const tr = {
  subject: "Siparişinizin ödeme bilgileri: {{ amount }}",
  html:
    "<p>Merhaba {{ customerName }},</p>" +
    "<p>Ürünleriniz {{ payBy }} tarihine kadar ayrıldı. <strong>{{ amount }}</strong> tutarını " +
    "aşağıdaki hesaba gönderin ve açıklamaya referansı yazın:</p>" +
    "<p>{{#if bankName}}Banka: {{ bankName }}<br>{{/if}}" +
    "Hesap adı: {{ accountName }}<br>" +
    "IBAN: <strong>{{ iban }}</strong><br>" +
    "Referans: <strong>{{ reference }}</strong></p>" +
    "<p>Ödemeniz ulaştığında siparişinizi e-postayla onaylarız.</p>",
  text:
    "Merhaba {{ customerName }},\n\n" +
    "Ürünleriniz {{ payBy }} tarihine kadar ayrıldı. {{ amount }} tutarını aşağıdaki hesaba " +
    "gönderin ve açıklamaya referansı yazın:\n\n" +
    "{{#if bankName}}Banka: {{ bankName }}\n{{/if}}" +
    "Hesap adı: {{ accountName }}\nIBAN: {{ iban }}\nReferans: {{ reference }}\n\n" +
    "Ödemeniz ulaştığında siparişinizi e-postayla onaylarız.\n",
}

/** Data used by admin previews and test sends; satisfies `bankTransferDataSchema`. */
export const bankTransferSample: BankTransferData = {
  customerName: "Ada Lovelace",
  amount: "$45.00",
  accountName: "Sample Store",
  iban: "DE89370400440532013000",
  reference: "rsv_SAMPLE1001",
  payBy: "January 4, 2027 at 12:00 PM",
}

export const bankTransferType = {
  code: "bank_transfer",
  channels: ["email"] as const,
  dataSchema: bankTransferDataSchema,
  defaultTemplates: { en, tr },
  sample: bankTransferSample,
} satisfies NotificationTypeDefinition
