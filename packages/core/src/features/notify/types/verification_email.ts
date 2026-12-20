// `verification_email` notification (15-bildirimler §2, 08-kimlik-dogrulama §1): the verification
// link carries a one-time secret. It travels only in the outbox payload and the rendered message;
// it is never written to `notification_log`, and the payload is scrubbed once the row is sent or dead.
import { z } from "zod"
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

const en = {
  subject: "Verify your e-mail address",
  html:
    "<p>Please confirm your e-mail address to finish creating your account.</p>" +
    '{{#if url}}<p><a href="{{ url }}">Verify my e-mail</a></p>{{/if}}' +
    "<p>If you did not create an account, you can ignore this e-mail.</p>",
  text:
    "Please confirm your e-mail address to finish creating your account.\n" +
    "{{#if url}}Verify my e-mail: {{ url }}\n{{/if}}" +
    "If you did not create an account, you can ignore this e-mail.\n",
}

const tr = {
  subject: "E-posta adresinizi doğrulayın",
  html:
    "<p>Hesabınızı oluşturmayı tamamlamak için e-posta adresinizi doğrulayın.</p>" +
    '{{#if url}}<p><a href="{{ url }}">E-postamı doğrula</a></p>{{/if}}' +
    "<p>Bir hesap oluşturmadıysanız bu e-postayı yok sayabilirsiniz.</p>",
  text:
    "Hesabınızı oluşturmayı tamamlamak için e-posta adresinizi doğrulayın.\n" +
    "{{#if url}}E-postamı doğrula: {{ url }}\n{{/if}}" +
    "Bir hesap oluşturmadıysanız bu e-postayı yok sayabilirsiniz.\n",
}

/** Data used by admin previews and test sends; satisfies `verificationEmailDataSchema`. */
export const verificationEmailSample: VerificationEmailData = {
  email: "ada@example.com",
  url: "https://example.com/account/verify?token=sample",
}

export const verificationEmailType = {
  code: "verification_email",
  channels: ["email"] as const,
  dataSchema: verificationEmailDataSchema,
  defaultTemplates: { en, tr },
  sample: verificationEmailSample,
} satisfies NotificationTypeDefinition
