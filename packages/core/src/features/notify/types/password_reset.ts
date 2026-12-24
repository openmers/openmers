// `password_reset` notification (15-bildirimler §2, 08-kimlik-dogrulama §2): the reset link is a
// one-time secret. It travels only in the outbox payload and the rendered message; it is never
// written to `notification_log`, and the payload is scrubbed once the row is sent or dead.

import { z } from "zod"
import { inEveryLanguage } from "../../../lib/locale"
import { m } from "../../../paraglide/messages.js"
import type { NotificationTypeDefinition } from "./registry"

export const passwordResetDataSchema = z.object({
  email: z.string(),
  url: z.string().optional(),
})

export type PasswordResetData = z.infer<typeof passwordResetDataSchema>

/** Snapshot from the `customer.password_reset` outbox payload. */
export function buildPasswordResetData(payload: Record<string, unknown>): PasswordResetData {
  return {
    email: typeof payload.email === "string" ? payload.email.trim() : "",
    url: typeof payload.url === "string" ? payload.url : undefined,
  }
}

const defaultTemplates = inEveryLanguage((t) => ({
  subject: m.mail_reset_your_password({}, t),
  html:
    `<p>${m.mail_we_received_a_request_to_reset_your_password({}, t)}</p>` +
    `{{#if url}}<p><a href="{{ url }}">${m.mail_choose_a_new_password({}, t)}</a></p>{{/if}}` +
    `<p>${m.mail_if_you_did_not_request_this_you_can({}, t)}</p>`,
  text:
    `${m.mail_we_received_a_request_to_reset_your_password({}, t)}\n` +
    `{{#if url}}${m.mail_choose_a_new_password_2({ url: "{{ url }}" }, t)}\n{{/if}}` +
    `${m.mail_if_you_did_not_request_this_you_can({}, t)}\n`,
}))

/** Data used by admin previews and test sends; satisfies `passwordResetDataSchema`. */
export const passwordResetSample: PasswordResetData = {
  email: "ada@example.com",
  url: "https://example.com/reset/sample",
}

export const passwordResetType = {
  code: "password_reset",
  channels: ["email"] as const,
  dataSchema: passwordResetDataSchema,
  defaultTemplates,
  sample: passwordResetSample,
} satisfies NotificationTypeDefinition
