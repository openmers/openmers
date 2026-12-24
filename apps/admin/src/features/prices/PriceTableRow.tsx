import { Badge, CurrencyInput, Hint, TableCell, TableRow, Text } from "@openmers/ui"
import { formatMoney } from "../../lib/format"
import { m } from "../../paraglide/messages.js"
import { currencySymbol } from "./money"
import type { ListedPrice, PriceEntry } from "./priceEntry"

/** A variant with its price in the list; without write access the prices are text. */
export function PriceTableRow({
  row,
  currency,
  mainCurrency,
  follows,
  canWrite,
  entry,
  error,
  onChange,
}: {
  row: ListedPrice
  currency: string
  /** Set when the shop's own price is shown next to it. */
  mainCurrency: string | undefined
  follows: boolean
  canWrite: boolean
  entry: PriceEntry
  error: string | undefined
  onChange: (change: Partial<PriceEntry>) => void
}) {
  const name = row.variantName ? `${row.productName} · ${row.variantName}` : row.productName
  const errorId = `price-error-${row.variantPublicId}`
  const field = (key: keyof PriceEntry, label: string, amount: number | null) =>
    canWrite ? (
      <CurrencyInput
        size="small"
        symbol={currencySymbol(currency)}
        code={currency}
        aria-label={label}
        aria-invalid={error ? true : undefined}
        aria-describedby={error ? errorId : undefined}
        value={entry[key]}
        onChange={(event) => onChange({ [key]: event.target.value })}
      />
    ) : (
      <Text size="small">{amount === null ? "-" : formatMoney(amount, currency)}</Text>
    )
  return (
    <TableRow>
      <TableCell>
        <div className="flex items-center gap-3">
          <div className="size-10 shrink-0 overflow-hidden rounded-md border border-border bg-muted">
            {row.thumbnailUrl ? (
              <img
                src={row.thumbnailUrl}
                alt=""
                loading="lazy"
                className="size-full object-cover"
              />
            ) : null}
          </div>
          <div className="flex min-w-0 flex-col">
            <Text size="small">{name}</Text>
            <Text size="small" className="text-muted-foreground">
              {row.sku}
            </Text>
            {error ? (
              <Hint id={errorId} variant="error" role="alert">
                {error}
              </Hint>
            ) : null}
          </div>
          {follows && row.origin === "fixed" ? (
            <Badge className="ms-auto">{m.show_fixed_prices()}</Badge>
          ) : null}
        </div>
      </TableCell>
      {mainCurrency ? (
        <TableCell>
          <Text size="small" className="text-muted-foreground">
            {row.mainAmount === null ? "-" : formatMoney(row.mainAmount, mainCurrency)}
          </Text>
        </TableCell>
      ) : null}
      <TableCell className="min-w-40">
        {field("amount", m.price_for({ name }), row.amount)}
      </TableCell>
      <TableCell className="min-w-40">
        {field("compareAt", m.compare_at_for({ name }), row.compareAtAmount)}
      </TableCell>
    </TableRow>
  )
}
