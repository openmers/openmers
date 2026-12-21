// Notification e-mail on the Node server: Resend or SMTP, chosen by which variable is set. The Worker
// reads `resendConfigFromEnv` directly, since SMTP needs Node sockets.
import { createSmtpEmailProvider } from "@openmers/builtin-email-smtp"
import { type Env, EnvError } from "./env"
import { type EmailConfig, resendConfigFromEnv } from "./resendEmail"

// shortcut: one sender for all sales channels, per-channel sender with the admin settings screen.
export function emailConfigFromEnv(
  env: Pick<Env, "OPENMERS_SMTP_URL" | "OPENMERS_RESEND_API_KEY" | "OPENMERS_EMAIL_FROM">,
): EmailConfig | undefined {
  const url = env.OPENMERS_SMTP_URL
  const from = env.OPENMERS_EMAIL_FROM
  if (url && env.OPENMERS_RESEND_API_KEY) {
    throw new EnvError("set only one of OPENMERS_RESEND_API_KEY and OPENMERS_SMTP_URL")
  }
  const resend = resendConfigFromEnv(env, (message) => new EnvError(message))
  if (resend) return resend
  if (!url && !from) return undefined
  if (!url) {
    throw new EnvError(
      "OPENMERS_RESEND_API_KEY or OPENMERS_SMTP_URL must be set when OPENMERS_EMAIL_FROM is set",
    )
  }
  if (!from) throw new EnvError("OPENMERS_EMAIL_FROM must be set when OPENMERS_SMTP_URL is set")
  try {
    return { email: createSmtpEmailProvider({ url }), from }
  } catch {
    // The parse error may mention the value; startup names the variable only.
    throw new EnvError("OPENMERS_SMTP_URL is invalid; use smtp:// or smtps:// with a host")
  }
}
