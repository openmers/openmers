import { formatMoney, Text } from "@openmers/ui"
import { m } from "../../paraglide/messages.js"

/** One price a waiting call would set, in minor units; `before` is the price now. */
export type PriceChange = {
  name: string
  minQty: number
  before: number | null
  amount: number
  compareAtAmount: number | null
}

/** Prices an approval would change: product, the price now struck through and the new one. */
export function PriceChanges({
  prices,
  currency,
  count,
}: {
  prices: PriceChange[]
  currency: string
  /** All prices of the call; `prices` holds the first ones. */
  count: number
}) {
  const more = count - prices.length
  return (
    <ul className="flex flex-col gap-1">
      {prices.map((price) => (
        <li
          key={`${price.name}-${price.minQty}-${price.amount}`}
          className="flex flex-wrap items-baseline gap-2"
        >
          <Text size="small">
            {price.name}
            {price.minQty > 1 ? ` (${price.minQty}+)` : null}
          </Text>
          {price.before === null ? null : (
            <Text size="small" className="text-muted-foreground line-through">
              {formatMoney(price.before, currency)}
            </Text>
          )}
          <Text size="small" weight="plus">
            {formatMoney(price.amount, currency)}
          </Text>
          {price.compareAtAmount === null ? null : (
            <Text size="small" className="text-muted-foreground">
              {m.compare_at()}: {formatMoney(price.compareAtAmount, currency)}
            </Text>
          )}
        </li>
      ))}
      {more > 0 ? (
        <li>
          <Text size="small" className="text-muted-foreground">
            {m.and_more_prices({ count: more })}
          </Text>
        </li>
      ) : null}
    </ul>
  )
}
