// `transfer_waiting_admin` notification: a checkout waits for a bank transfer. Only the merchant can see
// the money arrive, and the reservation ends if nobody confirms it.
import { z } from "zod"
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

const en = {
  subject: "Bank transfer expected: {{ amount }}",
  html:
    "<p>{{ customerName }} chose to pay <strong>{{ amount }}</strong> by bank transfer.</p>" +
    "<p>Reference: <strong>{{ reference }}</strong><br>Reserved until: {{ payBy }}</p>" +
    "<p>The order is placed once you confirm that the money has arrived.</p>" +
    '<p><a href="{{ link }}">Open the waiting transfers</a></p>',
  text:
    "{{ customerName }} chose to pay {{ amount }} by bank transfer.\n\n" +
    "Reference: {{ reference }}\nReserved until: {{ payBy }}\n\n" +
    "The order is placed once you confirm that the money has arrived.\n\n" +
    "Open the waiting transfers: {{ link }}\n",
}

const tr = {
  subject: "Havale bekleniyor: {{ amount }}",
  html:
    "<p>{{ customerName }}, <strong>{{ amount }}</strong> tutarını havaleyle ödemeyi seçti.</p>" +
    "<p>Referans: <strong>{{ reference }}</strong><br>Ürünler şu tarihe kadar ayrıldı: {{ payBy }}</p>" +
    "<p>Paranın geldiğini onayladığınızda sipariş oluşur.</p>" +
    '<p><a href="{{ link }}">Bekleyen havaleleri açın</a></p>',
  text:
    "{{ customerName }}, {{ amount }} tutarını havaleyle ödemeyi seçti.\n\n" +
    "Referans: {{ reference }}\nÜrünler şu tarihe kadar ayrıldı: {{ payBy }}\n\n" +
    "Paranın geldiğini onayladığınızda sipariş oluşur.\n\n" +
    "Bekleyen havaleleri açın: {{ link }}\n",
}

/** Data used by admin previews and test sends; satisfies `transferWaitingAdminDataSchema`. */
export const transferWaitingAdminSample: TransferWaitingAdminData = {
  customerName: "Ada Lovelace",
  amount: "$45.00",
  reference: "rsv_SAMPLE1001",
  payBy: "January 4, 2027 at 12:00 PM",
  link: "https://example.com/admin/orders",
}

export const transferWaitingAdminType = {
  code: "transfer_waiting_admin",
  channels: ["email"] as const,
  dataSchema: transferWaitingAdminDataSchema,
  defaultTemplates: { en, tr },
  sample: transferWaitingAdminSample,
} satisfies NotificationTypeDefinition
