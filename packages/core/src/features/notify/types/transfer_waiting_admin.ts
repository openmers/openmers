// `transfer_waiting_admin` notification: a checkout waits for a bank transfer. Only the merchant can see
// the money arrive, and the reservation ends if nobody confirms it.

import { z } from "zod"
import { inEveryLanguage } from "../../../lib/locale"
import { m } from "../../../paraglide/messages.js"
import type { NotificationTypeDefinition } from "./registry"

export const transferWaitingAdminDataSchema = z.object({
  customerName: z.string(),
  amount: z.string(),
  reference: z.string(),
  /** Formatted day the reservation ends. */
  payBy: z.string(),
  link: z.string(),
})

export type TransferWaitingAdminData = z.infer<typeof transferWaitingAdminDataSchema>

const defaultTemplates = inEveryLanguage((t) => ({
  subject: m.mail_bank_transfer_expected({ amount: "{{ amount }}" }, t),
  html:
    `<p>${m.mail_chose_to_pay_by_bank_transfer({ customerName: "{{ customerName }}", amount: "<strong>{{ amount }}</strong>" }, t)}</p>` +
    `<p>${m.mail_reference({ reference: "<strong>{{ reference }}</strong>" }, t)}<br>` +
    `${m.mail_reserved_until({ payBy: "{{ payBy }}" }, t)}</p>` +
    `<p>${m.mail_the_order_is_placed_once_you_confirm_that({}, t)}</p>` +
    `<p><a href="{{ link }}">${m.mail_open_the_waiting_transfers({}, t)}</a></p>`,
  text:
    `${m.mail_chose_to_pay_by_bank_transfer({ customerName: "{{ customerName }}", amount: "{{ amount }}" }, t)}\n\n` +
    `${m.mail_reference({ reference: "{{ reference }}" }, t)}\n` +
    `${m.mail_reserved_until({ payBy: "{{ payBy }}" }, t)}\n\n` +
    `${m.mail_the_order_is_placed_once_you_confirm_that({}, t)}\n\n` +
    `${m.mail_open_the_waiting_transfers_2({ link: "{{ link }}" }, t)}\n`,
}))

/** Data used by admin previews and test sends; satisfies `transferWaitingAdminDataSchema`. */
export const transferWaitingAdminSample: TransferWaitingAdminData = {
  customerName: "Ada Lovelace",
  amount: "$45.00",
  reference: "SAMPLE1001",
  payBy: "January 4, 2027 at 12:00 PM",
  link: "https://example.com/admin/orders",
}

export const transferWaitingAdminType = {
  code: "transfer_waiting_admin",
  channels: ["email"] as const,
  dataSchema: transferWaitingAdminDataSchema,
  defaultTemplates,
  sample: transferWaitingAdminSample,
} satisfies NotificationTypeDefinition
