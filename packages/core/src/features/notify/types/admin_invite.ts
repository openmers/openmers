// `admin_invite` notification (08-kimlik-dogrulama §4): the invite link carries a one-time secret
// in its fragment. It travels only in the outbox payload and the rendered message; it is never
// written to `notification_log`, and the payload is scrubbed once the row is sent or dead.

import { z } from "zod"
import { inEveryLanguage } from "../../../lib/locale"
import { m } from "../../../paraglide/messages.js"
import type { NotificationTypeDefinition } from "./registry"

export const adminInviteDataSchema = z.object({
  email: z.string(),
  name: z.string(),
  url: z.string().optional(),
})

export type AdminInviteData = z.infer<typeof adminInviteDataSchema>

/** Snapshot from the `admin.invite` outbox payload. */
export function buildAdminInviteData(payload: Record<string, unknown>): AdminInviteData {
  return {
    email: typeof payload.email === "string" ? payload.email.trim() : "",
    name: typeof payload.name === "string" ? payload.name : "",
    url: typeof payload.url === "string" ? payload.url : undefined,
  }
}

const defaultTemplates = inEveryLanguage((t) => ({
  subject: m.mail_you_have_been_invited_to_the_store_admin({}, t),
  html:
    `<p>${m.mail_hello_2({ name: "{{ name }}" }, t)}</p>` +
    `<p>${m.mail_you_have_been_invited_to_manage_the_store({}, t)}</p>` +
    `{{#if url}}<p><a href="{{ url }}">${m.mail_accept_the_invite_and_set_your_password({}, t)}</a></p>{{/if}}` +
    `<p>${m.mail_the_link_works_once_and_expires_in_seven({}, t)}</p>`,
  text:
    `${m.mail_hello_2({ name: "{{ name }}" }, t)}\n` +
    `${m.mail_you_have_been_invited_to_manage_the_store({}, t)}\n` +
    `{{#if url}}${m.mail_accept_the_invite_and_set_your_password_2({ url: "{{ url }}" }, t)}\n{{/if}}` +
    `${m.mail_the_link_works_once_and_expires_in_seven({}, t)}\n`,
}))

/** Data used by admin previews and test sends; satisfies `adminInviteDataSchema`. */
export const adminInviteSample: AdminInviteData = {
  email: "ada@example.com",
  name: "Ada",
  url: "https://example.com/admin/invite#token=sample",
}

export const adminInviteType = {
  code: "admin_invite",
  channels: ["email"] as const,
  dataSchema: adminInviteDataSchema,
  defaultTemplates,
  sample: adminInviteSample,
} satisfies NotificationTypeDefinition
