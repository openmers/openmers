import { createTokenSigner } from "../../../lib/signedToken"
import { deleteBackInStockByEmail } from "../../backInStock"
import type { CustomersCtx } from "../types"
import { withdrawSms } from "./phone"
import {
  currentConsent,
  customerIdByEmail,
  recordConsent,
  tryNormalizeEmail,
} from "./recordConsent"

// Signed one-click unsubscribe (02-ticaret §24.8): the token carries purpose + normalized address. It
// does not expire: an old mail's link must keep working.

const PURPOSE = "marketing"

export type UnsubscribeSigner = {
  sign(email: string): Promise<string>
  /** The normalized address when the signature holds, else `null`. */
  verify(token: string): Promise<string | null>
  /** For the link in a text message: the public id of the customer, short. */
  signCustomer(publicId: string): Promise<string>
  verifyCustomer(token: string): Promise<string | null>
}

export function createUnsubscribeSigner(secret: string): UnsubscribeSigner {
  const signer = createTokenSigner("unsubscribe", secret)
  return {
    signCustomer: signer.signShort,
    verifyCustomer: signer.verifyShort,
    async sign(email) {
      const normalized = tryNormalizeEmail(email)
      if (!normalized) throw new RangeError("invalid email")
      return signer.sign(`${PURPOSE}\n${normalized}`)
    },
    async verify(token) {
      const [purpose, email] = (await signer.verify(token))?.split("\n") ?? []
      return purpose === PURPOSE && email ? email : null
    },
  }
}

/** Link for marketing mail footers; the storefront page posts the token to the shop API. */
export async function unsubscribeLink(
  signer: UnsubscribeSigner,
  baseUrl: string,
  email: string,
): Promise<string> {
  const url = new URL("/unsubscribe", baseUrl)
  url.searchParams.set("token", await signer.sign(email))
  return url.toString()
}

/** Footer link plus the header value a mail provider may attach. */
export type MarketingUnsubscribe = {
  /** Absolute storefront URL to put in the mail footer. */
  link: string
  /** `List-Unsubscribe` value; only forward it when the provider can send custom headers. */
  headers: Readonly<Record<string, string>>
}

/**
 * Marketing mail footers: the signed link and its `List-Unsubscribe` value, for callers outside
 * notify. Built-in marketing notification types get their footer and one-click headers from the
 * notify delivery handler instead.
 */
export async function marketingUnsubscribe(
  signer: UnsubscribeSigner,
  baseUrl: string,
  email: string,
): Promise<MarketingUnsubscribe> {
  const link = await unsubscribeLink(signer, baseUrl, email)
  return { link, headers: { "List-Unsubscribe": `<${link}>` } }
}

/**
 * Applies an unsubscribe token. One from a text message ends only those; one from a mail deletes the address's back-in-stock subscriptions on every channel
 * (also guest ones), matching the global consent, and records `withdrawn` (source `unsubscribe`)
 * unless the latest consent is already withdrawn. Bad tokens and unknown addresses do nothing; the
 * caller answers the same in every case so the response never reveals whether an account exists.
 */
export async function unsubscribe(
  ctx: CustomersCtx,
  signer: UnsubscribeSigner,
  token: string,
): Promise<void> {
  const customer = await signer.verifyCustomer(token)
  if (customer) return withdrawSms(ctx, customer)
  const email = await signer.verify(token)
  if (!email) return
  await deleteBackInStockByEmail(ctx.platform, email)
  const customerId = await customerIdByEmail(ctx.platform, email)
  if (customerId === null) return
  const current = await currentConsent(ctx.platform, email)
  if (current && !current.granted) return
  await recordConsent(ctx, { customerId, granted: false, source: "unsubscribe" })
}
