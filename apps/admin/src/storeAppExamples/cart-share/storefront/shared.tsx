import { shop } from "@openmers/app"
import {
  Alert,
  Button,
  Empty,
  EmptyDescription,
  EmptyHeader,
  EmptyTitle,
  Skeleton,
} from "@openmers/shop-ui"
import { useEffect, useState } from "react"
import type { Line } from "../lib/link"
import { AddAll } from "./addAll"
import { ItemList } from "./itemList"
import { canBuy, money, type Row, rowsOf } from "./rows"
import { wordsOf } from "./words"

/** Where a shared link leads: what is in it, and the way into the visitor's own cart. */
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
  const [problem, setProblem] = useState<string>()
  // prices and stock are those this visitor sees, which only the browser can ask for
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
  const total = buyable.reduce((sum, { price, quantity }) => sum + (price ?? 0) * quantity, 0)
  return (
    <div className="flex flex-col gap-4">
      <ItemList rows={rows} words={words} lang={lang} />
      {buyable[0] ? (
        <div className="flex justify-between gap-4 font-medium">
          <span>{words.total}</span>
          <span>{money(total, buyable[0].currency, lang)}</span>
        </div>
      ) : null}
      <AddAll code={query.c} rows={buyable} words={words} />
    </div>
  )
}
