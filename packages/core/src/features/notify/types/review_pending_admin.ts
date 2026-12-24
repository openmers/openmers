// `review_pending_admin` notification (SIRA 227): moderators learn that a storefront review is
// waiting for approval. The review body is plain text and is escaped by the template engine when the
// HTML part renders.

import { z } from "zod"
import { inEveryLanguage } from "../../../lib/locale"
import { m } from "../../../paraglide/messages.js"
import type { NotificationTypeDefinition } from "./registry"

export const reviewPendingAdminDataSchema = z.object({
  productName: z.string(),
  rating: z.string(),
  author: z.string(),
  excerpt: z.string(),
  link: z.string(),
})

export type ReviewPendingAdminData = z.infer<typeof reviewPendingAdminDataSchema>

export type ReviewPendingAdminSource = {
  productName: string
  rating: number
  author: string
  excerpt: string
  link: string
}

export function buildReviewPendingAdminData(
  source: ReviewPendingAdminSource,
): ReviewPendingAdminData {
  return {
    productName: source.productName,
    rating: `${source.rating}/5`,
    author: source.author,
    excerpt: source.excerpt,
    link: source.link,
  }
}

const defaultTemplates = inEveryLanguage((t) => ({
  subject: m.mail_new_review_awaiting_moderation({}, t),
  html:
    `<p>${m.mail_a_new_review_for_is_awaiting_moderation({ productName: "<strong>{{ productName }}</strong>" }, t)}</p>` +
    `<p>${m.mail_rating({ rating: "{{ rating }}" }, t)}<br>` +
    `${m.mail_author({ author: "{{ author }}" }, t)}</p>` +
    "<p>{{ excerpt }}</p>" +
    `<p><a href="{{ link }}">${m.mail_open_the_review_queue({}, t)}</a></p>`,
  text:
    `${m.mail_a_new_review_for_is_awaiting_moderation({ productName: "{{ productName }}" }, t)}\n\n` +
    `${m.mail_rating({ rating: "{{ rating }}" }, t)}\n` +
    `${m.mail_author({ author: "{{ author }}" }, t)}\n\n` +
    "{{ excerpt }}\n\n" +
    `${m.mail_open_the_review_queue_2({ link: "{{ link }}" }, t)}\n`,
}))

/** Data used by admin previews and test sends; satisfies `reviewPendingAdminDataSchema`. */
export const reviewPendingAdminSample: ReviewPendingAdminData = {
  productName: "Linen shirt",
  rating: "4/5",
  author: "Ada L.",
  excerpt: "Lovely fabric and a true-to-size fit.",
  link: "https://example.com/admin/reviews",
}

export const reviewPendingAdminType = {
  code: "review_pending_admin",
  channels: ["email"] as const,
  dataSchema: reviewPendingAdminDataSchema,
  defaultTemplates,
  sample: reviewPendingAdminSample,
} satisfies NotificationTypeDefinition
