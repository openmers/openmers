// `admin_password_reset` notification (08-kimlik-dogrulama §2): the reset link carries a one-time
// secret in its fragment. It travels only in the outbox payload and the rendered message; it is
// never written to `notification_log`, and the payload is scrubbed once the row is sent or dead.
// The payload has the same fields as an invite, so the invite data schema and builder are reused.

import { inEveryLanguage } from "../../../lib/locale"
import { m } from "../../../paraglide/messages.js"
import { type AdminInviteData, adminInviteDataSchema } from "./admin_invite"
import type { NotificationTypeDefinition } from "./registry"

const defaultTemplates = inEveryLanguage((t) => ({
  subject: m.mail_reset_your_store_admin_password({}, t),
  html:
    `<p>${m.mail_hello_2({ name: "{{ name }}" }, t)}</p>` +
    `<p>${m.mail_we_received_a_request_to_reset_your_store({}, t)}</p>` +
    `{{#if url}}<p><a href="{{ url }}">${m.mail_choose_a_new_password({}, t)}</a></p>{{/if}}` +
    `<p>${m.mail_the_link_works_once_and_expires_in_one({}, t)}</p>`,
  text:
    `${m.mail_hello_2({ name: "{{ name }}" }, t)}\n` +
    `${m.mail_we_received_a_request_to_reset_your_store({}, t)}\n` +
    `{{#if url}}${m.mail_choose_a_new_password_2({ url: "{{ url }}" }, t)}\n{{/if}}` +
    `${m.mail_the_link_works_once_and_expires_in_one({}, t)}\n`,
}))

/** Data used by admin previews and test sends; satisfies `adminInviteDataSchema`. */
export const adminPasswordResetSample: AdminInviteData = {
  email: "ada@example.com",
  name: "Ada",
  url: "https://example.com/admin/reset-password#token=sample",
}

export const adminPasswordResetType = {
  code: "admin_password_reset",
  channels: ["email"] as const,
  dataSchema: adminInviteDataSchema,
  defaultTemplates,
  sample: adminPasswordResetSample,
} satisfies NotificationTypeDefinition
