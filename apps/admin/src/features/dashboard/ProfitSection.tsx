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
import { formatPercent } from "../../lib/format"
import { m } from "../../paraglide/messages.js"

/** Sales, cost of goods and profit in the range, and the products that earned most. */
export function ProfitSection({ range }: { range: { from: string; to: string } }) {
  const query = useQuery(rpc.admin.reports.profit.queryOptions({ input: range }))
  return (
    <Container className="flex flex-col gap-3">
      <div className="flex flex-col gap-1">
        <Heading level="h2">{m.profit()}</Heading>
        <Text size="small" className="text-muted-foreground">
          {m.goods_without_tax_and_shipping_minus_what_they()}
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
          {m.no_product_sales_in_this_period()}
        </Text>
      ) : (
        query.data.currencies.map((row) => {
          const { currency } = row
          const margin = row.costedSales > 0 ? (row.profit / row.costedSales) * 100 : null
          return (
            <div key={currency} className="flex flex-col gap-2">
              <Text weight="plus">
                {currency}: <Money amount={row.profit} currency={currency} />
                {margin === null ? null : ` (${formatPercent(margin)})`}
              </Text>
              {row.unknownQuantity > 0 ? (
                <Alert variant="warning">
                  {m.sold_pieces_have_no_cost_and_are_left({
                    unknownQuantity: row.unknownQuantity,
                  })}
                </Alert>
              ) : null}
              <div className="overflow-x-auto">
                <Table>
                  <TableHeader>
                    <TableRow>
                      <TableHeaderCell>{m.product()}</TableHeaderCell>
                      <TableHeaderCell className="text-end">{m.sold()}</TableHeaderCell>
                      <TableHeaderCell className="text-end">{m.sales_2()}</TableHeaderCell>
                      <TableHeaderCell className="text-end">{m.cost()}</TableHeaderCell>
                      <TableHeaderCell className="text-end">{m.profit()}</TableHeaderCell>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {row.items.map((item) => (
                      <TableRow key={item.sku}>
                        <TableCell>{item.name}</TableCell>
                        <TableCell className="text-end tabular-nums">{item.quantity}</TableCell>
                        {[item.sales, item.cost, item.profit].map((amount, index) => (
                          <TableCell
                            key={["sales", "cost", "profit"][index]}
                            className="text-end tabular-nums"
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
