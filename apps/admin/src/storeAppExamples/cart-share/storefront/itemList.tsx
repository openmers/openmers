import { Badge } from "@openmers/shop-ui"
import { canBuy, money, type Row } from "./rows"
import type { Words } from "./words"

/** What is in a shared cart. */
export function ItemList({ rows, words, lang }: { rows: Row[]; words: Words; lang: string }) {
  return (
    <ul className="flex flex-col divide-y">
      {rows.map((row) => (
        <li key={row.variant} className="flex items-center gap-4 py-3">
          {row.image ? (
            <img src={row.image.url} alt="" className="size-16 shrink-0 rounded-md object-cover" />
          ) : null}
          <div className="flex min-w-0 flex-1 flex-col gap-1">
            <span className="font-medium">{row.name}</span>
            {row.options ? <span className="text-sm">{row.options}</span> : null}
            <span className="text-sm text-muted-foreground">
              {words.pieces} {row.quantity}
            </span>
            {canBuy(row) ? null : <Badge variant="secondary">{words.out}</Badge>}
          </div>
          {row.price === null ? null : (
            <span>{money(row.price * row.quantity, row.currency, lang)}</span>
          )}
        </li>
      ))}
    </ul>
  )
}
