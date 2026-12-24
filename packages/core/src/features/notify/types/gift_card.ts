// `gift_card` notification: the shop sends a gift card; the mail carries the code itself.
import { z } from "zod"
import type { NotificationTypeDefinition } from "./registry"

const giftCardDataSchema = z.object({
  amount: z.string(),
  code: z.string(),
  message: z.string().optional(),
  /** Last day it can be used, already written out. */
  expires: z.string().optional(),
  /** The account page where the code is entered. */
  url: z.string().optional(),
})

export type GiftCardMailData = z.infer<typeof giftCardDataSchema>

const en = {
  subject: "You have a gift card of {{ amount }}",
  html:
    "<p>Hello,</p><p>Here is a gift card of <strong>{{ amount }}</strong> for you.</p>" +
    "{{#if message}}<p>{{ message }}</p>{{/if}}" +
    "<p>Your code: <strong>{{ code }}</strong></p>" +
    "{{#if expires}}<p>Use it by {{ expires }}.</p>{{/if}}" +
    "<p>Enter the code in your account; the amount is then taken off your next orders.</p>" +
    '{{#if url}}<p><a href="{{ url }}">Go to your account</a></p>{{/if}}',
  text:
    "Hello,\n\nHere is a gift card of {{ amount }} for you.\n" +
    "{{#if message}}\n{{ message }}\n{{/if}}" +
    "\nYour code: {{ code }}\n" +
    "{{#if expires}}Use it by {{ expires }}.\n{{/if}}" +
    "\nEnter the code in your account; the amount is then taken off your next orders.\n" +
    "{{#if url}}{{ url }}\n{{/if}}",
}

const tr = {
  subject: "{{ amount }} tutarında bir hediye kartınız var",
  html:
    "<p>Merhaba,</p><p>Size <strong>{{ amount }}</strong> tutarında bir hediye kartı gönderdik.</p>" +
    "{{#if message}}<p>{{ message }}</p>{{/if}}" +
    "<p>Kodunuz: <strong>{{ code }}</strong></p>" +
    "{{#if expires}}<p>Son kullanma günü: {{ expires }}.</p>{{/if}}" +
    "<p>Kodu hesabınıza girin; tutar sonraki siparişlerinizden düşülür.</p>" +
    '{{#if url}}<p><a href="{{ url }}">Hesabınıza gidin</a></p>{{/if}}',
  text:
    "Merhaba,\n\nSize {{ amount }} tutarında bir hediye kartı gönderdik.\n" +
    "{{#if message}}\n{{ message }}\n{{/if}}" +
    "\nKodunuz: {{ code }}\n" +
    "{{#if expires}}Son kullanma günü: {{ expires }}.\n{{/if}}" +
    "\nKodu hesabınıza girin; tutar sonraki siparişlerinizden düşülür.\n" +
    "{{#if url}}{{ url }}\n{{/if}}",
}

export const giftCardType = {
  code: "gift_card",
  channels: ["email"] as const,
  dataSchema: giftCardDataSchema,
  defaultTemplates: { en, tr },
  /** Data used by admin previews and test sends. */
  sample: {
    amount: "$50.00",
    code: "ABCD-EFGH-JKLM-NPQR",
    message: "Happy birthday!",
    expires: "December 31, 2027",
    url: "https://shop.example.com/account",
  },
} satisfies NotificationTypeDefinition
