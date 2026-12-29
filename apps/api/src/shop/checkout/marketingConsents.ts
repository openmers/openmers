import {
  agreeToMarketing,
  MARKETING_EMAIL_CONSENT,
  MARKETING_WHATSAPP_CONSENT,
  recordWhatsappConsent,
} from "@openmers/core"
import type { ApiContext } from "../../rpc/base"

/** The marketing boxes of the checkout only grant; one left unticked never withdraws an earlier yes. */
export async function recordMarketingConsents(
  { ctx, customer }: Pick<ApiContext, "ctx" | "customer">,
  given: {
    consents: readonly string[]
    email: string | null
    phone: string | null | undefined
    textVersion: string | null
  },
): Promise<void> {
  const { consents, email, phone, textVersion } = given
  if (consents.includes(MARKETING_EMAIL_CONSENT)) {
    await agreeToMarketing(ctx, {
      customerId: customer?.id ?? null,
      email,
      channelId: ctx.channel.id,
      textVersion,
    })
  }
  // Only signed-in shoppers are asked: nobody could confirm that a guest's number is theirs.
  if (consents.includes(MARKETING_WHATSAPP_CONSENT) && customer && phone?.startsWith("+")) {
    await recordWhatsappConsent(ctx, {
      customerId: customer.id,
      granted: true,
      phone,
      source: "checkout",
      textVersion,
    })
  }
}
