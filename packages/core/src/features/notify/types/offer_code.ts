// `offer_code` notification: the discount code someone asked for in a pop-up of the shop.

import { z } from "zod"
import { inEveryLanguage } from "../../../lib/locale"
import { m } from "../../../paraglide/messages.js"
import type { NotificationTypeDefinition } from "./registry"

const offerCodeDataSchema = z.object({
  code: z.string(),
  /** Last day it can be used, already written out. */
  expires: z.string().optional(),
})

const defaultTemplates = inEveryLanguage((t) => ({
  subject: m.mail_your_discount_code({ code: "{{ code }}" }, t),
  html:
    `<p>${m.mail_hello({}, t)}</p>` +
    `<p>${m.mail_here_is_your_discount({}, t)}</p>` +
    `<p>${m.mail_your_code({ code: "<strong>{{ code }}</strong>" }, t)}</p>` +
    `{{#if expires}}<p>${m.mail_use_it_by({ expires: "{{ expires }}" }, t)}</p>{{/if}}` +
    `<p>${m.mail_enter_the_code_in_the_cart({}, t)}</p>`,
  text:
    `${m.mail_hello({}, t)}\n\n` +
    `${m.mail_here_is_your_discount({}, t)}\n` +
    `${m.mail_your_code({ code: "{{ code }}" }, t)}\n` +
    `{{#if expires}}${m.mail_use_it_by({ expires: "{{ expires }}" }, t)}\n{{/if}}` +
    `${m.mail_enter_the_code_in_the_cart({}, t)}\n`,
}))

export const offerCodeType = {
  code: "offer_code",
  channels: ["email"] as const,
  dataSchema: offerCodeDataSchema,
  defaultTemplates,
  /** Data used by admin previews and test sends. */
  sample: { code: "HI7KQ2MX9P4T", expires: "December 31, 2027" },
} satisfies NotificationTypeDefinition
