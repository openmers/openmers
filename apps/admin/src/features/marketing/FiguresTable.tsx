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
import type { ReactNode } from "react"
import { formatPercent } from "../../lib/format"
import { m } from "../../paraglide/messages.js"

type Figures = {
  visitors: number
  cart: number
  checkout: number
  orders: number
  sales: { currency: string; amount: number }[]
}
export type FiguresRow = { id: string; name: ReactNode; hint?: string; figures: Figures }

const share = (part: number, all: number) => (all === 0 ? "—" : formatPercent((part / all) * 100))

/** What each way in brought: visitors, how far they got, orders and sales. */
export function FiguresTable({ label, rows }: { label: string; rows: FiguresRow[] }) {
  const heads = [m.visitors(), m.filled_the_cart(), m.reached_the_checkout(), m.orders()]
  return (
    <div className="overflow-x-auto">
      <Table>
        <TableHeader>
          <TableRow>
            <TableHeaderCell>{label}</TableHeaderCell>
            {[...heads, m.conversion(), m.order_totals()].map((head) => (
              <TableHeaderCell key={head} className="text-end">
                {head}
              </TableHeaderCell>
            ))}
          </TableRow>
        </TableHeader>
        <TableBody>
          {rows.map(({ id, name, hint, figures }) => (
            <TableRow key={id}>
              <TableCell>
                {name}
                {hint ? (
                  <Text size="small" className="text-muted-foreground">
                    {hint}
                  </Text>
                ) : null}
              </TableCell>
              {[figures.visitors, figures.cart, figures.checkout, figures.orders].map(
                (count, index) => (
                  <TableCell key={heads[index]} className="text-end tabular-nums">
                    {count}
                  </TableCell>
                ),
              )}
              <TableCell className="text-end tabular-nums">
                {share(figures.orders, figures.visitors)}
              </TableCell>
              <TableCell className="text-end tabular-nums">
                {figures.sales.length === 0
                  ? "—"
                  : figures.sales.map(({ currency, amount }) => (
                      <div key={currency}>
                        <Money amount={amount} currency={currency} />
                      </div>
                    ))}
              </TableCell>
            </TableRow>
          ))}
        </TableBody>
      </Table>
    </div>
  )
}
