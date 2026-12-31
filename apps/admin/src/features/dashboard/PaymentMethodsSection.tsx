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

/** Paid revenue and order count per payment method in the selected range, per currency. */
export function PaymentMethodsSection({ range }: { range: { from: string; to: string } }) {
  const query = useQuery(rpc.admin.reports.paymentMethods.queryOptions({ input: range }))

  return (
    <Container className="flex flex-col gap-3">
      <div className="flex flex-col gap-1">
        <Heading level="h2">{m.sales_by_payment_method()}</Heading>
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
          {m.no_paid_payments_in_this_period()}
        </Text>
      ) : (
        query.data.currencies.map((row) => (
          <div key={row.currency} className="flex flex-col gap-2">
            <Text weight="plus">{row.currency}</Text>
            {row.items.length === 0 ? (
              <Text size="small" className="text-muted-foreground">
                {m.no_paid_payments_in_this_period()}
              </Text>
            ) : (
              <div className="overflow-x-auto">
                <Table>
                  <TableHeader>
                    <TableRow>
                      <TableHeaderCell>{m.payment_method()}</TableHeaderCell>
                      <TableHeaderCell className="text-end">{m.orders()}</TableHeaderCell>
                      <TableHeaderCell className="text-end">{m.revenue()}</TableHeaderCell>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {row.items.map((item) => (
                      <TableRow key={item.methodCode}>
                        <TableCell>{item.methodName}</TableCell>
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
