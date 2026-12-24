// `refund_failed_admin` notification: the provider rejected a refund it had accepted, so the
// customer was told about money that never came. The customer's `refund_settled` data plus the
// order's admin page.

import { z } from "zod"
import { inEveryLanguage } from "../../../lib/locale"
import { m } from "../../../paraglide/messages.js"
import {
  type RefundSettledData,
  refundSettledDataSchema,
  refundSettledSample,
} from "./refund_settled"
import type { NotificationTypeDefinition } from "./registry"

const dataSchema = refundSettledDataSchema.extend({
  // rows queued before the link existed still send
  link: z.string().default(""),
})

const defaultTemplates = inEveryLanguage((t) => ({
  subject: m.mail_refund_failed_for_order({ number: "{{ number }}" }, t),
  html:
    `<p>${m.mail_the_payment_provider_rejected_the_refund_of_for({ amount: "<strong>{{ amount }}</strong>", number: "<strong>{{ number }}</strong>" }, t)}</p>` +
    `<p>${m.mail_did_not_get_this_money_refund_it_again({ customerName: "{{ customerName }}" }, t)}</p>` +
    `<p><a href="{{ link }}">${m.mail_open_the_order({}, t)}</a></p>`,
  text:
    `${m.mail_the_payment_provider_rejected_the_refund_of_for({ amount: "{{ amount }}", number: "{{ number }}" }, t)}\n\n` +
    `${m.mail_did_not_get_this_money_refund_it_again({ customerName: "{{ customerName }}" }, t)}\n\n` +
    `${m.mail_open_the_order_2({ link: "{{ link }}" }, t)}\n`,
}))

export const refundFailedAdminType = {
  code: "refund_failed_admin",
  channels: ["email"] as const,
  dataSchema,
  defaultTemplates,
  sample: {
    ...(refundSettledSample satisfies RefundSettledData),
    link: "https://example.com/admin/orders/ord_1001",
  },
} satisfies NotificationTypeDefinition
