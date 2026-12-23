import { confirmBackInStock } from "../../backInStock"
import { type EmailConfirmSigner, emailConfirmStatement } from "../../emailConfirm"
import type { CustomersCtx } from "../types"
import {
  currentConsent,
  customerIdByEmail,
  recordConsent,
  tryNormalizeEmail,
} from "./recordConsent"

/**
 * The marketing box of the checkout. A signed-in customer has confirmed the address already. A guest can
 * type any address, so nothing is recorded yet: its owner agrees with the link in a mail (`confirmEmail`).
 */
export async function agreeToMarketing(
  ctx: CustomersCtx & { lang: string },
  input: {
    customerId: number | null
    email: string | null
    channelId: number
    textVersion: string | null
  },
): Promise<void> {
  const { customerId, channelId, textVersion } = input
  if (customerId !== null) {
    await recordConsent(ctx, { customerId, granted: true, source: "checkout", textVersion })
    return
  }
  const email = tryNormalizeEmail(input.email ?? "")
  if (!email || (await currentConsent(ctx.platform, email))?.granted) return
  await ctx.platform.atomic([
    await emailConfirmStatement(
      ctx.platform.db,
      { kind: "marketing", email, channelId, lang: ctx.lang, textVersion },
      ctx.now,
    ),
  ])
}

/**
 * Applies the link of a confirmation mail; `false` when it has expired or no longer stands for
 * anything, such as a consent withdrawn after the mail was sent.
 */
export async function confirmEmail(
  ctx: CustomersCtx,
  signer: EmailConfirmSigner,
  token: string,
): Promise<boolean> {
  const confirmation = await signer.verify(token, ctx.now)
  if (!confirmation) return false
  if (confirmation.kind === "stock") return confirmBackInStock(ctx.platform, confirmation, ctx.now)

  const customerId = await customerIdByEmail(ctx.platform, confirmation.email)
  if (customerId === null) return false
  const current = await currentConsent(ctx.platform, confirmation.email)
  if (current?.granted) return true
  if (current && current.createdAt > confirmation.issuedAt) return false
  await recordConsent(ctx, {
    customerId,
    granted: true,
    source: "checkout",
    reason: "confirmed by e-mail",
    textVersion: confirmation.textVersion,
  })
  return true
}
