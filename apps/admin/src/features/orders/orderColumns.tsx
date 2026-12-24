import { Badge, createDataTableColumnHelper } from "@openmers/ui"
import { FulfillmentBadge, PaymentBadge } from "../../components/OrderBadges"
import { formatDate, formatMoney } from "../../lib/format"
import { statusLabel } from "../../lib/statusLabel"
import { m } from "../../paraglide/messages.js"

export type OrderRow = {
  id: string
  number: string
  state: string
  paymentStatus: string
  fulfillmentStatus: string
  currency: string
  totalGross: number
  stockException: boolean
  placedAt: number
  buyer?: string | null
  onHold?: boolean
  paymentDueAt?: number | null
}

const column = createDataTableColumnHelper<OrderRow>()

export const orderColumns = [
  column.select(),
  column.accessor("number", { header: m.order() }),
  column.accessor("placedAt", {
    header: m.placed(),
    cell: ({ row }) => formatDate(row.original.placedAt),
  }),
  column.accessor("buyer", {
    header: m.customer(),
    cell: ({ row }) => row.original.buyer ?? "-",
  }),
  column.accessor("state", {
    header: m.status(),
    cell: ({ row }) => statusLabel(row.original.state),
  }),
  column.accessor("stockException", {
    header: m.stock(),
    cell: ({ row }) =>
      row.original.stockException ? <Badge color="red">{m.not_reserved()}</Badge> : null,
  }),
  column.accessor("paymentStatus", {
    header: m.payment_2(),
    cell: ({ row }) => <PaymentBadge order={row.original} />,
  }),
  column.accessor("fulfillmentStatus", {
    header: m.shipping(),
    cell: ({ row }) =>
      row.original.state === "cancelled" ? (
        "-"
      ) : (
        <FulfillmentBadge
          status={
            row.original.onHold && row.original.state === "placed"
              ? "on_hold"
              : row.original.fulfillmentStatus
          }
        />
      ),
  }),
  column.accessor("totalGross", {
    header: m.total(),
    align: "right",
    headerAlign: "right",
    cell: ({ row }) => formatMoney(row.original.totalGross, row.original.currency),
  }),
]
