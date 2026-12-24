// `gift_card` notification: the shop sends a gift card; the mail carries the code itself.

import { z } from "zod"
import { inEveryLanguage } from "../../../lib/locale"
import { m } from "../../../paraglide/messages.js"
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

const defaultTemplates = inEveryLanguage((t) => ({
  subject: m.mail_you_have_a_gift_card_of({ amount: "{{ amount }}" }, t),
  html:
    `<p>${m.mail_hello({}, t)}</p>` +
    `<p>${m.mail_here_is_a_gift_card_of_for_you({ amount: "<strong>{{ amount }}</strong>" }, t)}</p>` +
    "{{#if message}}<p>{{ message }}</p>{{/if}}" +
    `<p>${m.mail_your_code({ code: "<strong>{{ code }}</strong>" }, t)}</p>` +
    `{{#if expires}}<p>${m.mail_use_it_by({ expires: "{{ expires }}" }, t)}</p>{{/if}}` +
    `<p>${m.mail_enter_the_code_in_your_account_the_amount({}, t)}</p>` +
    `{{#if url}}<p><a href="{{ url }}">${m.mail_go_to_your_account({}, t)}</a></p>{{/if}}`,
  text:
    `${m.mail_hello({}, t)}\n\n` +
    `${m.mail_here_is_a_gift_card_of_for_you({ amount: "{{ amount }}" }, t)}\n` +
    "{{#if message}}\n" +
    "{{ message }}\n{{/if}}" +
    "\n" +
    `${m.mail_your_code({ code: "{{ code }}" }, t)}\n` +
    `{{#if expires}}${m.mail_use_it_by({ expires: "{{ expires }}" }, t)}\n{{/if}}` +
    "\n" +
    `${m.mail_enter_the_code_in_your_account_the_amount({}, t)}\n` +
    "{{#if url}}{{ url }}\n{{/if}}",
}))

export const giftCardType = {
  code: "gift_card",
  channels: ["email"] as const,
  dataSchema: giftCardDataSchema,
  defaultTemplates,
  /** Data used by admin previews and test sends. */
  sample: {
    amount: "$50.00",
    code: "ABCD-EFGH-JKLM-NPQR",
    message: "Happy birthday!",
    expires: "December 31, 2027",
    url: "https://shop.example.com/account",
  },
} satisfies NotificationTypeDefinition
