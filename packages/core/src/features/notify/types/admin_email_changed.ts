// `admin_email_changed` notification: tells the old address that it no longer signs in, so a change
// the admin did not make is noticed. It carries no link or secret.

import { z } from "zod"
import { inEveryLanguage } from "../../../lib/locale"
import { m } from "../../../paraglide/messages.js"
import type { NotificationTypeDefinition } from "./registry"

const adminEmailChangedDataSchema = z.object({ name: z.string(), newEmail: z.string() })

const defaultTemplates = inEveryLanguage((t) => ({
  subject: m.mail_your_store_admin_e_mail_was_changed({}, t),
  html:
    `<p>${m.mail_hello_2({ name: "{{ name }}" }, t)}</p>` +
    `<p>${m.mail_your_store_admin_sign_in_address_is_now({ newEmail: "{{ newEmail }}" }, t)}</p>` +
    `<p>${m.mail_if_you_did_not_make_this_change_tell({}, t)}</p>`,
  text:
    `${m.mail_hello_2({ name: "{{ name }}" }, t)}\n` +
    `${m.mail_your_store_admin_sign_in_address_is_now({ newEmail: "{{ newEmail }}" }, t)}\n` +
    `${m.mail_if_you_did_not_make_this_change_tell({}, t)}\n`,
}))

export const adminEmailChangedType = {
  code: "admin_email_changed",
  channels: ["email"] as const,
  dataSchema: adminEmailChangedDataSchema,
  defaultTemplates,
  sample: { name: "Ada", newEmail: "ada.new@example.com" },
} satisfies NotificationTypeDefinition
