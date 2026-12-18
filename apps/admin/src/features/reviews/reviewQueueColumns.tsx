import {
  createDataTableColumnHelper,
  createDataTableCommandHelper,
  StatusBadge,
} from "@openmers/ui"
import { Link } from "@tanstack/react-router"
import { formatDate } from "../../lib/format"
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

export const statusLabel: Record<ReviewStatus, string> = {
  pending: "Pending",
  approved: "Approved",
  flagged: "Flagged",
  rejected: "Rejected",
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
    header: "Rating",
    cell: ({ row }) => <span className="tabular-nums">{row.original.rating} / 5</span>,
  }),
  column.accessor("title", {
    header: "Title",
    cell: ({ row }) => row.original.title ?? "-",
  }),
  column.accessor("body", {
    header: "Body",
    cell: ({ row }) => <span className="line-clamp-2">{row.original.body}</span>,
  }),
  column.accessor("productId", {
    header: "Product",
    cell: ({ row }) => (
      <Link
        to="/products/$productId"
        params={{ productId: row.original.productId }}
        className="txt-compact-small-plus hover:underline"
      >
        {row.original.productId}
      </Link>
    ),
  }),
  column.accessor("createdAt", {
    header: "Date",
    cell: ({ row }) => formatDate(row.original.createdAt),
  }),
  column.accessor("status", {
    header: "Status",
    cell: ({ row }) => (
      <StatusBadge color={statusColor[row.original.status]}>
        {statusLabel[row.original.status]}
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
