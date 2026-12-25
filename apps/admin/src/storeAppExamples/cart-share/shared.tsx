import { type ShopItem, shop } from "@openmers/app"
import { Alert, Badge, Button, Empty, Skeleton, Text } from "@openmers/ui"
import { ShoppingCart } from "@openmers/ui/icons"
import { useEffect, useState } from "react"
import { wordsOf } from "./words"

type Row = ShopItem & { quantity: number }

/** The items of a link as the shop sells them now; names and prices never come from the link. */
async function rowsOf(code: string): Promise<Row[]> {
  const lines = (await shop.run("opened", { code })) as
    | { variant: string; quantity: number }[]
    | null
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
export default function SharedCart({ lang, query }: { lang: string; query: { c?: string } }) {
  const words = wordsOf(lang)
  const code = query.c ?? ""
  const [rows, setRows] = useState<Row[]>()
  const [busy, setBusy] = useState(false)
  const [problem, setProblem] = useState<string>()
  const [cart, setCart] = useState<string>()
  useEffect(() => {
    rowsOf(code)
      .then(setRows)
      .catch((error: Error) => setProblem(error.message))
  }, [code])

  if (!rows) {
    return problem ? <Alert variant="error">{problem}</Alert> : <Skeleton className="h-40 w-full" />
  }
  if (rows.length === 0) {
    return (
      <Empty icon={ShoppingCart} title={words.gone} description={words.goneHint}>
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
      await shop.run("taken", { code }).catch(() => undefined)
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
    <div className="flex flex-col gap-4 p-1">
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
              <Text weight="plus">{row.name}</Text>
              {row.options ? <Text size="small">{row.options}</Text> : null}
              <Text size="small" className="text-muted-foreground">
                {words.pieces} {row.quantity}
              </Text>
              {canBuy(row) ? null : (
                <div>
                  <Badge>{words.out}</Badge>
                </div>
              )}
            </div>
            {row.price === null ? null : (
              <Text>{money(row.price * row.quantity, row.currency, lang)}</Text>
            )}
          </li>
        ))}
      </ul>
      {buyable[0] ? (
        <div className="flex justify-between gap-4">
          <Text weight="plus">{words.total}</Text>
          <Text weight="plus">{money(total, buyable[0].currency, lang)}</Text>
        </div>
      ) : null}
      {problem ? <Alert variant="error">{problem}</Alert> : null}
      {cart ? (
        <>
          <Alert variant="warning">{words.some}</Alert>
          <Button onClick={() => shop.open(cart)}>{words.toCart}</Button>
        </>
      ) : (
        <>
          <Button size="large" isLoading={busy} disabled={buyable.length === 0} onClick={add}>
            <ShoppingCart />
            {words.add}
          </Button>
          <Text size="small" className="text-muted-foreground">
            {words.kept}
          </Text>
        </>
      )}
    </div>
  )
}
