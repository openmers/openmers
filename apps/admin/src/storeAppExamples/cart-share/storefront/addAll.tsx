import { shop } from "@openmers/app"
import { Alert, Button, Spinner } from "@openmers/shop-ui"
import { ShoppingCart } from "@openmers/shop-ui/icons"
import { useState } from "react"
import type { Row } from "./rows"
import type { Words } from "./words"

/** One button that puts everything into the visitor's own cart, and what came of it. */
export function AddAll({ code, rows, words }: { code?: string; rows: Row[]; words: Words }) {
  const [busy, setBusy] = useState(false)
  const [problem, setProblem] = useState<string>()
  const [cart, setCart] = useState<string>()

  async function add() {
    setBusy(true)
    setProblem(undefined)
    try {
      const lines = rows.map(({ variant, quantity }) => ({ variant, quantity }))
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

  return (
    <>
      {problem ? <Alert variant="destructive">{problem}</Alert> : null}
      {cart ? (
        <>
          <Alert role="status">{words.some}</Alert>
          <Button onClick={() => shop.open(cart)}>{words.toCart}</Button>
        </>
      ) : (
        <>
          <Button size="lg" disabled={busy || rows.length === 0} onClick={add}>
            {busy ? <Spinner /> : <ShoppingCart />}
            {words.add}
          </Button>
          <p className="text-sm text-muted-foreground">{words.kept}</p>
        </>
      )}
    </>
  )
}
