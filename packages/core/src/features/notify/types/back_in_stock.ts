// `back_in_stock` notification: one mail per subscription when the variant can be ordered again. The
// product name is escaped by the template engine; the link is present only when the channel has a
// primary domain. Marketing: it carries the signed unsubscribe footer and one-click headers.

import { z } from "zod"
import { inEveryLanguage } from "../../../lib/locale"
import { m } from "../../../paraglide/messages.js"
import type { NotificationTypeDefinition } from "./registry"

export const backInStockDataSchema = z.object({
  productName: z.string(),
  url: z.string().optional(),
})

export type BackInStockData = z.infer<typeof backInStockDataSchema>

const defaultTemplates = inEveryLanguage((t) => ({
  subject: m.mail_is_back_in_stock({ productName: "{{ productName }}" }, t),
  html:
    `<p>${m.mail_good_news_is_back_in_stock({ productName: "<strong>{{ productName }}</strong>" }, t)}</p>` +
    `{{#if url}}<p><a href="{{ url }}">${m.mail_view_the_product({}, t)}</a></p>{{/if}}`,
  text:
    `${m.mail_good_news_is_back_in_stock({ productName: "{{ productName }}" }, t)}\n` +
    "{{#if url}}\n" +
    `${m.mail_view_the_product_2({ url: "{{ url }}" }, t)}\n{{/if}}`,
}))

/** Data used by admin previews and test sends; satisfies `backInStockDataSchema`. */
export const backInStockSample: BackInStockData = {
  productName: "Sample item",
  url: "https://shop.example.com/products/sample-item",
}

export const backInStockType = {
  code: "back_in_stock",
  channels: ["email"] as const,
  dataSchema: backInStockDataSchema,
  defaultTemplates,
  sample: backInStockSample,
  marketing: true,
} satisfies NotificationTypeDefinition
