import { createResendEmailProvider } from "@openmers/builtin-email-resend"
import type { EmailProvider } from "@openmers/core"

export type EmailConfig = { email: EmailProvider; from: string }

/** The provider both targets can run; `undefined` when no key is set. `fail` builds the caller's error. */
export function resendConfigFromEnv(
  env: { OPENMERS_RESEND_API_KEY?: string; OPENMERS_EMAIL_FROM?: string },
  fail: (message: string) => Error,
): EmailConfig | undefined {
  const apiKey = env.OPENMERS_RESEND_API_KEY
  if (!apiKey) return undefined
  const from = env.OPENMERS_EMAIL_FROM
  if (!from) throw fail("OPENMERS_EMAIL_FROM must be set when OPENMERS_RESEND_API_KEY is set")
  return { email: createResendEmailProvider({ apiKey }), from }
}
