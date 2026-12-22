import {
  Alert,
  Container,
  Heading,
  Money,
  Skeleton,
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

/** Top customers by paid order total in the selected range, grouped per currency by the API. */
export function TopCustomersSection({ range }: { range: { from: string; to: string } }) {
  const query = useQuery(rpc.admin.reports.topCustomers.queryOptions({ input: range }))

  return (
    <Container className="flex flex-col gap-3">
      <div className="flex flex-col gap-1">
        <Heading level="h2">Top customers</Heading>
        <Text size="small" className="text-muted-foreground">
          Paid orders only.
        </Text>
      </div>
      {query.error ? (
        <Alert variant="error">{toApiError(query.error).message}</Alert>
      ) : !query.data ? (
        <Skeleton className="h-32 w-full" />
      ) : query.data.currencies.length === 0 ? (
        <Text size="small" className="text-muted-foreground">
          No paid orders in this period.
        </Text>
      ) : (
        query.data.currencies.map((row) => (
          <div key={row.currency} className="flex flex-col gap-2">
            <Text weight="plus">{row.currency}</Text>
            {row.items.length === 0 ? (
              <Text size="small" className="text-muted-foreground">
                No paid orders in this period.
              </Text>
            ) : (
              <div className="overflow-x-auto">
                <Table>
                  <TableHeader>
                    <TableRow>
                      <TableHeaderCell>Customer</TableHeaderCell>
                      <TableHeaderCell className="text-right">Orders</TableHeaderCell>
                      <TableHeaderCell className="text-right">Total</TableHeaderCell>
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
                              className="txt-compact-small-plus hover:underline"
                            >
                              {item.displayName}
                            </Link>
                          ) : (
                            item.displayName
                          )}
                        </TableCell>
                        <TableCell className="text-right tabular-nums">{item.orderCount}</TableCell>
                        <TableCell className="text-right tabular-nums">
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
