// EmailProvider port (15-bildirimler §1): a provider sends one rendered message and returns its id.
// The outbox row id is passed as the idempotency key.

export interface EmailMessage {
  to: string
  from: string
  /** Where a reply goes; without it a reply goes to `from`. */
  replyTo?: string
  subject: string
  html: string
  text: string
  idempotencyKey: string
  /** Extra mail headers (e.g. `List-Unsubscribe`); providers that cannot carry them may drop them. */
  headers?: Readonly<Record<string, string>>
}

export interface EmailSendResult {
  providerId: string
}

export interface EmailProvider {
  send(message: EmailMessage): Promise<EmailSendResult>
}

/**
 * An e-mail module as listed under `email` in `store.config.ts`. The one whose environment variable
 * is set does the sending, so the choice is made per deployment and not in code.
 */
export type EmailModule = {
  /** Variable holding the provider key or address, e.g. `OPENMERS_RESEND_API_KEY`. */
  env: string
  /** What a usable value looks like; shown when `create` refuses one. Never the value itself. */
  expects: string
  create(value: string): EmailProvider
}
