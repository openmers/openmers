import {
  Money,
  Table,
  TableBody,
  TableCell,
  TableHeader,
  TableHeaderCell,
  TableRow,
  Text,
} from "@openmers/ui"
import { m } from "../../paraglide/messages.js"

type Item = {
  variantPublicId: string | null
  productName: string
  variantName: string
  sku: string | null
  quantity: number
  netAmount: number
}

/** Top-selling variants for one currency, capped by the API at ten rows. */
export function TopProductsTable({ currency, items }: { currency: string; items: Item[] }) {
  if (items.length === 0) {
    return (
      <Text size="small" className="text-muted-foreground">
        {m.no_product_sales_in_this_period()}
      </Text>
    )
  }

  return (
    <div className="overflow-x-auto">
      <Table>
        <TableHeader>
          <TableRow>
            <TableHeaderCell>{m.product()}</TableHeaderCell>
            <TableHeaderCell>{m.sku()}</TableHeaderCell>
            <TableHeaderCell className="text-end">{m.qty()}</TableHeaderCell>
            <TableHeaderCell className="text-end">{m.net()}</TableHeaderCell>
          </TableRow>
        </TableHeader>
        <TableBody>
          {items.map((item) => (
            <TableRow
              key={`${item.variantPublicId ?? item.sku ?? item.productName}-${item.variantName}`}
            >
              <TableCell>
                <span className="block max-w-xs truncate">{item.productName}</span>
                <Text size="small" className="text-muted-foreground">
                  {item.variantName}
                </Text>
              </TableCell>
              <TableCell>{item.sku ?? "—"}</TableCell>
              <TableCell className="text-end tabular-nums">{item.quantity}</TableCell>
              <TableCell className="text-end tabular-nums">
                <Money amount={item.netAmount} currency={currency} />
              </TableCell>
            </TableRow>
          ))}
        </TableBody>
      </Table>
    </div>
  )
}
