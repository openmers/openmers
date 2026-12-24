// `verification_email` notification (15-bildirimler §2, 08-kimlik-dogrulama §1): the verification
// link carries a one-time secret. It travels only in the outbox payload and the rendered message;
// it is never written to `notification_log`, and the payload is scrubbed once the row is sent or dead.

import { z } from "zod"
import { inEveryLanguage } from "../../../lib/locale"
import { m } from "../../../paraglide/messages.js"
import type { NotificationTypeDefinition } from "./registry"

export const verificationEmailDataSchema = z.object({
  email: z.string(),
  url: z.string().optional(),
})

export type VerificationEmailData = z.infer<typeof verificationEmailDataSchema>

/** Snapshot from the `customer.verification_email` outbox payload. */
export function buildVerificationEmailData(
  payload: Record<string, unknown>,
): VerificationEmailData {
  return {
    email: typeof payload.email === "string" ? payload.email.trim() : "",
    url: typeof payload.url === "string" ? payload.url : undefined,
  }
}

const defaultTemplates = inEveryLanguage((t) => ({
  subject: m.mail_verify_your_e_mail_address({}, t),
  html:
    `<p>${m.mail_please_confirm_your_e_mail_address_to_finish({}, t)}</p>` +
    `{{#if url}}<p><a href="{{ url }}">${m.mail_verify_my_e_mail({}, t)}</a></p>{{/if}}` +
    `<p>${m.mail_if_you_did_not_create_an_account_you({}, t)}</p>`,
  text:
    `${m.mail_please_confirm_your_e_mail_address_to_finish({}, t)}\n` +
    `{{#if url}}${m.mail_verify_my_e_mail_2({ url: "{{ url }}" }, t)}\n{{/if}}` +
    `${m.mail_if_you_did_not_create_an_account_you({}, t)}\n`,
}))

/** Data used by admin previews and test sends; satisfies `verificationEmailDataSchema`. */
export const verificationEmailSample: VerificationEmailData = {
  email: "ada@example.com",
  url: "https://example.com/account/verify?token=sample",
}

export const verificationEmailType = {
  code: "verification_email",
  channels: ["email"] as const,
  dataSchema: verificationEmailDataSchema,
  defaultTemplates,
  sample: verificationEmailSample,
} satisfies NotificationTypeDefinition
