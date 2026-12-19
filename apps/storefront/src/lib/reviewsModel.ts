import { toReplyModel } from "./reviewReply"
import { formatUtcDate } from "./utcDate"

/** Dates render in the page language, always in UTC (server-side rendering has no visitor zone). */
export function formatReviewDate(ms: number, lang: string): string {
  return formatUtcDate(lang, { dateStyle: "medium" }, ms)
}

export type ReviewItemModel = {
  id: string
  rating: number
  title: string | null
  body: string
  displayName: string
  verifiedPurchase: boolean
  dateText: string
  reply: { body: string; dateText: string } | null
}

export type ReviewsModel = {
  count: number
  average: number | null
  items: ReviewItemModel[]
  nextCursor: string | null
  signedIn: boolean
  notice: string | null
  noticeIsError: boolean
}

type ApiReview = {
  id: string
  rating: number
  title: string | null
  body: string
  displayName: string
  verifiedPurchase: boolean
  createdAt: number
  reply?: { body: string; repliedAt: number } | null
}

export function toItem(review: ApiReview, lang: string): ReviewItemModel {
  const { createdAt, reply, ...rest } = review
  return {
    ...rest,
    dateText: formatReviewDate(createdAt, lang),
    reply: toReplyModel(reply, (ms) => formatReviewDate(ms, lang)),
  }
}
