import { type PhoneChannel, phoneConsent, phoneConsentStatement } from "../consents/phone"
import type { CustomerAdminCtx } from "../types"
import { type CustomerRef, editableCustomer } from "./contact"
import { edited } from "./editCustomer"

/**
 * Records what the customer said about marketing on WhatsApp or by SMS outside the shop; `reason` stays in the
 * log as the proof. `phone` is E.164; without one the number they agreed with before, or their own.
 */
export async function setCustomerPhoneConsent(
  ctx: CustomerAdminCtx,
  input: CustomerRef & { channel: PhoneChannel; granted: boolean; phone?: string; reason: string },
): Promise<{ changed: boolean }> {
  const { platform: p, now } = ctx
  const { channel, granted, reason } = input
  const row = await editableCustomer(p, input)
  const current = await phoneConsent(p, row.id, channel)
  const phone = input.phone || current?.phone || row.phone || ""
  const same = granted ? current?.granted && current.phone === phone : !current?.granted
  if (same) return { changed: false }
  await p.atomic([
    phoneConsentStatement(
      p.db,
      { customerId: row.id, channel, granted, phone, source: "admin", reason },
      now,
    ),
    edited(ctx, input, `customers:set_${channel}`, { granted }),
  ])
  return { changed: true }
}
