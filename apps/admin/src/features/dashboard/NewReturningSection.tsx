import {
  Alert,
  Container,
  Heading,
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
import { rpc } from "../../lib/api"
import { toApiError } from "../../lib/apiError"
import { m } from "../../paraglide/messages.js"

/** New vs returning customers in the selected range: customers, orders and revenue, per currency. */
export function NewReturningSection({ range }: { range: { from: string; to: string } }) {
  const query = useQuery(rpc.admin.reports.newReturning.queryOptions({ input: range }))

  return (
    <Container className="flex flex-col gap-3">
      <div className="flex flex-col gap-1">
        <Heading level="h2">{m.new_vs_returning_customers()}</Heading>
        <Text size="small" className="text-muted-foreground">
          {m.paid_orders_only()}
        </Text>
      </div>
      {query.error ? (
        <Alert variant="error" role="alert">
          {toApiError(query.error).message}
        </Alert>
      ) : !query.data ? (
        <SkeletonCard className="h-32" />
      ) : query.data.currencies.length === 0 ? (
        <Text size="small" className="text-muted-foreground">
          {m.no_customer_orders_in_this_period()}
        </Text>
      ) : (
        query.data.currencies.map((row) => (
          <div key={row.currency} className="flex flex-col gap-2">
            <Text weight="plus">{row.currency}</Text>
            <div className="overflow-x-auto">
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHeaderCell>{m.group()}</TableHeaderCell>
                    <TableHeaderCell className="text-end">{m.customers()}</TableHeaderCell>
                    <TableHeaderCell className="text-end">{m.orders()}</TableHeaderCell>
                    <TableHeaderCell className="text-end">{m.revenue()}</TableHeaderCell>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {[
                    [m.new(), row.newCustomers, row.newOrders, row.newTotal] as const,
                    [
                      m.returning(),
                      row.returningCustomers,
                      row.returningOrders,
                      row.returningTotal,
                    ] as const,
                  ].map(([label, customers, orders, total]) => (
                    <TableRow key={label}>
                      <TableCell>{label}</TableCell>
                      <TableCell className="text-end tabular-nums">{customers}</TableCell>
                      <TableCell className="text-end tabular-nums">{orders}</TableCell>
                      <TableCell className="text-end tabular-nums">
                        <Money amount={total} currency={row.currency} />
                      </TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            </div>
          </div>
        ))
      )}
    </Container>
  )
}
