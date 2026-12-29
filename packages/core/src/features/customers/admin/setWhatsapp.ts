import { whatsappConsent, whatsappConsentStatement } from "../consents/whatsapp"
import type { CustomerAdminCtx } from "../types"
import { type CustomerRef, editableCustomer } from "./contact"
import { edited } from "./editCustomer"

/**
 * Records what the customer said about marketing on WhatsApp outside the shop; `reason` stays in the
 * log as the proof. `phone` is E.164; without one the number they agreed with before, or their own.
 */
export async function setCustomerWhatsapp(
  ctx: CustomerAdminCtx,
  input: CustomerRef & { granted: boolean; phone?: string; reason: string },
): Promise<{ changed: boolean }> {
  const { platform: p, now } = ctx
  const { granted, reason } = input
  const row = await editableCustomer(p, input)
  const current = await whatsappConsent(p, row.id)
  const phone = input.phone || current?.phone || row.phone || ""
  const same = granted ? current?.granted && current.phone === phone : !current?.granted
  if (same) return { changed: false }
  await p.atomic([
    whatsappConsentStatement(
      p.db,
      { customerId: row.id, granted, phone, source: "admin", reason },
      now,
    ),
    edited(ctx, input, "customers:set_whatsapp", { granted }),
  ])
  return { changed: true }
}
