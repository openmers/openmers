// `low_stock_admin` notification (SIRA 238): admins learn that a variant's sellable quantity
// crossed from above the channel threshold to at-or-below it. The threshold crossing is detected
// once at the stock write.

import { z } from "zod"
import { inEveryLanguage } from "../../../lib/locale"
import { m } from "../../../paraglide/messages.js"
import type { NotificationTypeDefinition } from "./registry"

export const lowStockAdminDataSchema = z.object({
  productName: z.string(),
  variantName: z.string(),
  available: z.string(),
  threshold: z.string(),
  link: z.string(),
})

export type LowStockAdminData = z.infer<typeof lowStockAdminDataSchema>

export type LowStockAdminSource = {
  productName: string
  variantName: string
  available: number
  threshold: number
  link: string
}

export function buildLowStockAdminData(source: LowStockAdminSource): LowStockAdminData {
  return {
    productName: source.productName,
    variantName: source.variantName,
    available: String(source.available),
    threshold: String(source.threshold),
    link: source.link,
  }
}

const defaultTemplates = inEveryLanguage((t) => ({
  subject: m.mail_low_stock({ productName: "{{ productName }}" }, t),
  html:
    `<p>${m.mail_is_at_or_below_its_low_stock_threshold({ productName: "<strong>{{ productName }}</strong>" }, t)}</p>` +
    `<p>${m.mail_variant({ variantName: "{{ variantName }}" }, t)}<br>` +
    `${m.mail_available({ available: "{{ available }}" }, t)}<br>` +
    `${m.mail_threshold({ threshold: "{{ threshold }}" }, t)}</p>` +
    `<p><a href="{{ link }}">${m.mail_open_stock({}, t)}</a></p>`,
  text:
    `${m.mail_is_at_or_below_its_low_stock_threshold({ productName: "{{ productName }}" }, t)}\n\n` +
    `${m.mail_variant({ variantName: "{{ variantName }}" }, t)}\n` +
    `${m.mail_available({ available: "{{ available }}" }, t)}\n` +
    `${m.mail_threshold({ threshold: "{{ threshold }}" }, t)}\n\n` +
    `${m.mail_open_stock_2({ link: "{{ link }}" }, t)}\n`,
}))

/** Data used by admin previews and test sends; satisfies `lowStockAdminDataSchema`. */
export const lowStockAdminSample: LowStockAdminData = {
  productName: "Linen shirt",
  variantName: "LINEN-S-BEIGE",
  available: "3",
  threshold: "5",
  link: "https://example.com/admin/stock",
}

export const lowStockAdminType = {
  code: "low_stock_admin",
  channels: ["email"] as const,
  dataSchema: lowStockAdminDataSchema,
  defaultTemplates,
  sample: lowStockAdminSample,
} satisfies NotificationTypeDefinition
