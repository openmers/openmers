import { createTokenSigner } from "../../lib/signedToken"

/** How long the link in a confirmation mail works; unconfirmed requests are dropped after it too. */
export const EMAIL_CONFIRM_TTL_MS = 7 * 24 * 60 * 60 * 1000

/** What the owner of an address agrees to by following the link. */
export type EmailConfirmation = {
  kind: "stock" | "marketing"
  /** Normalized address. */
  email: string
  channelId: number
  issuedAt: number
  /** Legal text version the shopper saw, when known. */
  textVersion: string | null
}

export type EmailConfirmSigner = {
  sign(confirmation: EmailConfirmation): Promise<string>
  /** `null` for a forged or expired token. */
  verify(token: string, now: number): Promise<EmailConfirmation | null>
}

export function createEmailConfirmSigner(secret: string): EmailConfirmSigner {
  const signer = createTokenSigner("email-confirm", secret)
  return {
    sign: (c) =>
      signer.sign([c.kind, c.email, c.channelId, c.issuedAt, c.textVersion ?? ""].join("\n")),
    async verify(token, now) {
      const text = await signer.verify(token)
      if (!text) return null
      const [kind, email = "", channelId, issuedAt, textVersion] = text.split("\n")
      if (kind !== "stock" && kind !== "marketing") return null
      if (now - Number(issuedAt) > EMAIL_CONFIRM_TTL_MS) return null
      return {
        kind,
        email,
        channelId: Number(channelId),
        issuedAt: Number(issuedAt),
        textVersion: textVersion || null,
      }
    },
  }
}
