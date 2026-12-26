import { type ShopItem, shop } from "@openmers/app"
import {
  Alert,
  Badge,
  Button,
  Empty,
  EmptyDescription,
  EmptyHeader,
  EmptyTitle,
  Skeleton,
  Spinner,
} from "@openmers/shop-ui"
import { ShoppingCart } from "@openmers/shop-ui/icons"
import { useEffect, useState } from "react"
import type { Line } from "../lib/link"
import { wordsOf } from "./words"

type Row = ShopItem & { quantity: number }

/** The items of a link as the shop sells them now; names and prices never come from the link. */
async function rowsOf(lines: Line[] | null): Promise<Row[]> {
  if (!lines) return []
  const amounts = new Map(lines.map(({ variant, quantity }) => [variant, quantity]))
  const items = await shop.items([...amounts.keys()])
  return items.map((item) => ({ ...item, quantity: amounts.get(item.variant) ?? 1 }))
}

function money(minor: number, currency: string, lang: string): string {
  const format = new Intl.NumberFormat(lang, { style: "currency", currency })
  return format.format(minor / 10 ** (format.resolvedOptions().maximumFractionDigits ?? 2))
}

const canBuy = ({ price, stockBucket }: ShopItem) => price !== null && stockBucket !== "out"

/** Where a shared link leads: what is in it, and one button that puts it into the visitor's own cart. */
export default function SharedCart({
  lang,
  query,
  loaded,
}: {
  lang: string
  query: { c?: string }
  loaded: Line[] | null
}) {
  const words = wordsOf(lang)
  const [rows, setRows] = useState<Row[]>()
  const [busy, setBusy] = useState(false)
  const [problem, setProblem] = useState<string>()
  const [cart, setCart] = useState<string>()
  useEffect(() => {
    rowsOf(loaded)
      .then(setRows)
      .catch((error: Error) => setProblem(error.message))
  }, [loaded])

  if (!rows) {
    return problem ? (
      <Alert variant="destructive">{problem}</Alert>
    ) : (
      <Skeleton className="h-40 w-full" />
    )
  }
  if (rows.length === 0) {
    return (
      <Empty>
        <EmptyHeader>
          <EmptyTitle>{words.gone}</EmptyTitle>
          <EmptyDescription>{words.goneHint}</EmptyDescription>
        </EmptyHeader>
        <Button onClick={() => shop.open("/")}>{words.toShop}</Button>
      </Empty>
    )
  }

  const buyable = rows.filter(canBuy)
  async function add() {
    setBusy(true)
    setProblem(undefined)
    try {
      const lines = buyable.map(({ variant, quantity }) => ({ variant, quantity }))
      const done = await shop.addToCart(lines)
      if (done.added === 0) return setProblem(words.none)
      // the count is for the shop; the visitor does not wait for a second try
      await shop.run("taken", { code: query.c }).catch(() => undefined)
      if (done.refused.length === 0) return shop.open(done.cart)
      setCart(done.cart)
    } catch (error) {
      setProblem((error as Error).message)
    } finally {
      setBusy(false)
    }
  }

  const total = buyable.reduce((sum, { price, quantity }) => sum + (price ?? 0) * quantity, 0)
  return (
    <div className="flex flex-col gap-4">
      <ul className="flex flex-col divide-y">
        {rows.map((row) => (
          <li key={row.variant} className="flex items-center gap-4 py-3">
            {row.image ? (
              <img
                src={row.image.url}
                alt=""
                className="size-16 shrink-0 rounded-md object-cover"
              />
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
      {buyable[0] ? (
        <div className="flex justify-between gap-4 font-medium">
          <span>{words.total}</span>
          <span>{money(total, buyable[0].currency, lang)}</span>
        </div>
      ) : null}
      {problem ? <Alert variant="destructive">{problem}</Alert> : null}
      {cart ? (
        <>
          <Alert role="status">{words.some}</Alert>
          <Button onClick={() => shop.open(cart)}>{words.toCart}</Button>
        </>
      ) : (
        <>
          <Button size="lg" disabled={busy || buyable.length === 0} onClick={add}>
            {busy ? <Spinner /> : <ShoppingCart />}
            {words.add}
          </Button>
          <p className="text-sm text-muted-foreground">{words.kept}</p>
        </>
      )}
    </div>
  )
}
