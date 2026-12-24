// `email_confirm` notification: the owner of an address typed into a form agrees to what was asked for,
// a back-in-stock notice or marketing mail. The link's signed token is never logged.

import { z } from "zod"
import { inEveryLanguage } from "../../../lib/locale"
import { m } from "../../../paraglide/messages.js"
import type { NotificationTypeDefinition } from "./registry"

export const emailConfirmDataSchema = z.object({
  url: z.string(),
  /** Set for a back-in-stock request; without it the mail asks about marketing mail. */
  productName: z.string().optional(),
})

export type EmailConfirmData = z.infer<typeof emailConfirmDataSchema>

const defaultTemplates = inEveryLanguage((t) => ({
  subject: m.mail_please_confirm_your_e_mail_address({}, t),
  html:
    `{{#if productName}}<p>${m.mail_you_asked_us_to_write_to_you_when({ productName: "<strong>{{ productName }}</strong>" }, t)}</p>` +
    `{{else}}<p>${m.mail_you_asked_to_receive_our_news_and_offers({}, t)}</p>{{/if}}` +
    `<p><a href="{{ url }}">${m.mail_yes_this_is_my_address({}, t)}</a></p>` +
    `<p>${m.mail_the_link_works_for_7_days_if_this({}, t)}</p>`,
  text:
    `{{#if productName}}${m.mail_you_asked_us_to_write_to_you_when({ productName: "{{ productName }}" }, t)}{{else}}${m.mail_you_asked_to_receive_our_news_and_offers({}, t)}{{/if}}` +
    "\n\n" +
    `${m.mail_yes_this_is_my_address_2({ url: "{{ url }}" }, t)}\n\n` +
    `${m.mail_the_link_works_for_7_days_if_this({}, t)}\n`,
}))

/** Data used by admin previews and test sends; satisfies `emailConfirmDataSchema`. */
export const emailConfirmSample: EmailConfirmData = {
  url: "https://shop.example.com/confirm-email?token=sample",
  productName: "Sample item",
}

export const emailConfirmType = {
  code: "email_confirm",
  channels: ["email"] as const,
  dataSchema: emailConfirmDataSchema,
  defaultTemplates,
  sample: emailConfirmSample,
} satisfies NotificationTypeDefinition
