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
import { rpc } from "../../lib/api"
import { toApiError } from "../../lib/apiError"

/** Sales, cost of goods and profit in the range, and the products that earned most. */
export function ProfitSection({ range }: { range: { from: string; to: string } }) {
  const query = useQuery(rpc.admin.reports.profit.queryOptions({ input: range }))
  return (
    <Container className="flex flex-col gap-3">
      <div className="flex flex-col gap-1">
        <Heading level="h2">Profit</Heading>
        <Text size="small" className="text-muted-foreground">
          Goods without tax and shipping, minus what they cost when they were sold.
        </Text>
      </div>
      {query.error ? (
        <Alert variant="error" role="alert">
          {toApiError(query.error).message}
        </Alert>
      ) : !query.data ? (
        <Skeleton className="h-32 w-full" />
      ) : query.data.currencies.length === 0 ? (
        <Text size="small" className="text-muted-foreground">
          No product sales in this period.
        </Text>
      ) : (
        query.data.currencies.map((row) => {
          const { currency } = row
          const margin = row.costedSales > 0 ? (row.profit / row.costedSales) * 100 : null
          return (
            <div key={currency} className="flex flex-col gap-2">
              <Text weight="plus">
                {currency}: <Money amount={row.profit} currency={currency} />
                {margin === null ? null : ` (${margin.toFixed(1)}%)`}
              </Text>
              {row.unknownQuantity > 0 ? (
                <Alert variant="warning">
                  {row.unknownQuantity} sold pieces have no cost and are left out of the profit.
                  Enter the cost on the variant; it counts for new orders.
                </Alert>
              ) : null}
              <div className="overflow-x-auto">
                <Table>
                  <TableHeader>
                    <TableRow>
                      <TableHeaderCell>Product</TableHeaderCell>
                      <TableHeaderCell className="text-right">Sold</TableHeaderCell>
                      <TableHeaderCell className="text-right">Sales</TableHeaderCell>
                      <TableHeaderCell className="text-right">Cost</TableHeaderCell>
                      <TableHeaderCell className="text-right">Profit</TableHeaderCell>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {row.items.map((item) => (
                      <TableRow key={item.sku}>
                        <TableCell>{item.name}</TableCell>
                        <TableCell className="text-right tabular-nums">{item.quantity}</TableCell>
                        {[item.sales, item.cost, item.profit].map((amount, index) => (
                          <TableCell
                            key={["sales", "cost", "profit"][index]}
                            className="text-right tabular-nums"
                          >
                            {amount === null ? "—" : <Money amount={amount} currency={currency} />}
                          </TableCell>
                        ))}
                      </TableRow>
                    ))}
                  </TableBody>
                </Table>
              </div>
            </div>
          )
        })
      )}
    </Container>
  )
}
