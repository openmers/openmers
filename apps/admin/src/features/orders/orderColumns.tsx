import { Badge, createDataTableColumnHelper } from "@openmers/ui"
import { FulfillmentBadge, PaymentBadge } from "../../components/OrderBadges"
import { formatDate, formatMoney } from "../../lib/format"
import { statusLabel } from "../../lib/statusLabel"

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
  column.accessor("number", { header: "Order" }),
  column.accessor("placedAt", {
    header: "Placed",
    cell: ({ row }) => formatDate(row.original.placedAt),
  }),
  column.accessor("buyer", {
    header: "Customer",
    cell: ({ row }) => row.original.buyer ?? "-",
  }),
  column.accessor("state", {
    header: "Status",
    cell: ({ row }) => statusLabel(row.original.state),
  }),
  column.accessor("stockException", {
    header: "Stock",
    cell: ({ row }) =>
      row.original.stockException ? <Badge color="red">Not reserved</Badge> : null,
  }),
  column.accessor("paymentStatus", {
    header: "Payment",
    cell: ({ row }) => <PaymentBadge order={row.original} />,
  }),
  column.accessor("fulfillmentStatus", {
    header: "Shipping",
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
    header: "Total",
    align: "right",
    headerAlign: "right",
    cell: ({ row }) => formatMoney(row.original.totalGross, row.original.currency),
  }),
]
