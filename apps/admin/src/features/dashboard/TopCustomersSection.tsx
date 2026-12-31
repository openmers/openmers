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
import { Link } from "@tanstack/react-router"
import { rpc } from "../../lib/api"
import { toApiError } from "../../lib/apiError"
import { m } from "../../paraglide/messages.js"

/** Top customers by paid order total in the selected range, grouped per currency by the API. */
export function TopCustomersSection({ range }: { range: { from: string; to: string } }) {
  const query = useQuery(rpc.admin.reports.topCustomers.queryOptions({ input: range }))

  return (
    <Container className="flex flex-col gap-3">
      <div className="flex flex-col gap-1">
        <Heading level="h2">{m.top_customers()}</Heading>
        <Text size="small" className="text-muted-foreground">
          {m.paid_orders_only()}
        </Text>
      </div>
      {query.error ? (
        <Alert variant="error">{toApiError(query.error).message}</Alert>
      ) : !query.data ? (
        <SkeletonCard className="h-32" />
      ) : query.data.currencies.length === 0 ? (
        <Text size="small" className="text-muted-foreground">
          {m.no_paid_orders_in_this_period()}
        </Text>
      ) : (
        query.data.currencies.map((row) => (
          <div key={row.currency} className="flex flex-col gap-2">
            <Text weight="plus">{row.currency}</Text>
            {row.items.length === 0 ? (
              <Text size="small" className="text-muted-foreground">
                {m.no_paid_orders_in_this_period()}
              </Text>
            ) : (
              <div className="overflow-x-auto">
                <Table>
                  <TableHeader>
                    <TableRow>
                      <TableHeaderCell>{m.customer()}</TableHeaderCell>
                      <TableHeaderCell className="text-end">{m.orders()}</TableHeaderCell>
                      <TableHeaderCell className="text-end">{m.total()}</TableHeaderCell>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {row.items.map((item) => (
                      <TableRow key={item.customerPublicId}>
                        <TableCell>
                          {item.customerPublicId ? (
                            <Link
                              to="/customers/$customerId"
                              params={{ customerId: item.customerPublicId }}
                              className="text-sm font-medium hover:underline"
                            >
                              {item.displayName}
                            </Link>
                          ) : (
                            item.displayName
                          )}
                        </TableCell>
                        <TableCell className="text-end tabular-nums">{item.orderCount}</TableCell>
                        <TableCell className="text-end tabular-nums">
                          <Money amount={item.total} currency={row.currency} />
                        </TableCell>
                      </TableRow>
                    ))}
                  </TableBody>
                </Table>
              </div>
            )}
          </div>
        ))
      )}
    </Container>
  )
}
