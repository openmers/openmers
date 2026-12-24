import {
  createDataTableColumnHelper,
  createDataTableCommandHelper,
  StatusBadge,
} from "@openmers/ui"
import { Link } from "@tanstack/react-router"
import { formatDate } from "../../lib/format"
import { m } from "../../paraglide/messages.js"
import { ReviewActions } from "./ReviewActions"
import type { ReviewReply } from "./ReviewReplyControl"

export type ReviewStatus = "pending" | "approved" | "flagged" | "rejected"

export type Row = {
  id: string
  productId: string
  rating: number
  title: string | null
  body: string
  displayName: string
  status: ReviewStatus
  verifiedPurchase: boolean
  locale: string
  source: "storefront" | "import" | "invite"
  createdAt: number
  updatedAt: number
  reply: ReviewReply
}

export const STATUS_LABELS: Record<ReviewStatus, string> = {
  pending: m.pending(),
  approved: m.approved(),
  flagged: m.flagged(),
  rejected: m.rejected(),
}

const statusColor: Record<ReviewStatus, "green" | "red" | "orange" | "blue"> = {
  pending: "orange",
  approved: "green",
  flagged: "blue",
  rejected: "red",
}

export const FILTERS: ReviewStatus[] = ["pending", "approved", "flagged", "rejected"]

const column = createDataTableColumnHelper<Row>()
export const command = createDataTableCommandHelper().command

export const columns = [
  column.accessor("rating", {
    header: m.rating(),
    cell: ({ row }) => <span className="tabular-nums">{row.original.rating} / 5</span>,
  }),
  column.accessor("title", {
    header: m.title(),
    cell: ({ row }) => row.original.title ?? "-",
  }),
  column.accessor("body", {
    header: m.body(),
    cell: ({ row }) => <span className="line-clamp-2">{row.original.body}</span>,
  }),
  column.accessor("productId", {
    header: m.product(),
    cell: ({ row }) => (
      <Link
        to="/products/$productId"
        params={{ productId: row.original.productId }}
        className="text-sm font-medium hover:underline"
      >
        {row.original.productId}
      </Link>
    ),
  }),
  column.accessor("createdAt", {
    header: m.date(),
    cell: ({ row }) => formatDate(row.original.createdAt),
  }),
  column.accessor("status", {
    header: m.status(),
    cell: ({ row }) => (
      <StatusBadge color={statusColor[row.original.status]}>
        {STATUS_LABELS[row.original.status]}
      </StatusBadge>
    ),
  }),
  column.display({
    id: "actions",
    header: "",
    cell: ({ row }) => <ReviewActions review={row.original} />,
  }),
]

export const selectableColumns = [column.select(), ...columns]
