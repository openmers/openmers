import {
  Alert,
  Money,
  SkeletonCard,
  Table,
  TableBody,
  TableCell,
  TableHeader,
  TableHeaderCell,
  TableRow,
  Text,
} from "@openmers/ui"
import { useQuery } from "@tanstack/react-query"
import { Link } from "@tanstack/react-router"
import { rpc } from "../../lib/api"
import { toApiError } from "../../lib/apiError"
import { formatDate } from "../../lib/format"
import { m } from "../../paraglide/messages.js"

/** The five newest orders from the indexed order table, each linked to its detail screen. */
export function RecentOrders() {
  const query = useQuery(rpc.admin.orders.list.queryOptions({ input: { limit: 5 } }))

  if (query.error)
    return (
      <Alert variant="error" role="alert">
        {toApiError(query.error).message}
      </Alert>
    )
  if (!query.data) return <SkeletonCard className="h-32" />
  if (query.data.items.length === 0) {
    return (
      <Text size="small" className="text-muted-foreground">
        {m.no_orders_yet()}
      </Text>
    )
  }

  return (
    <div className="overflow-x-auto">
      <Table>
        <TableHeader>
          <TableRow>
            <TableHeaderCell>{m.order()}</TableHeaderCell>
            <TableHeaderCell>{m.placed()}</TableHeaderCell>
            <TableHeaderCell className="text-end">{m.total()}</TableHeaderCell>
          </TableRow>
        </TableHeader>
        <TableBody>
          {query.data.items.map((order) => (
            <TableRow key={order.id}>
              <TableCell>
                <Link
                  to="/orders/$orderId"
                  params={{ orderId: order.id }}
                  className="text-sm font-medium hover:underline"
                >
                  {order.number}
                </Link>
              </TableCell>
              <TableCell>{formatDate(order.placedAt)}</TableCell>
              <TableCell className="text-end tabular-nums">
                <Money amount={order.totalGross} currency={order.currency} />
              </TableCell>
            </TableRow>
          ))}
        </TableBody>
      </Table>
    </div>
  )
}
