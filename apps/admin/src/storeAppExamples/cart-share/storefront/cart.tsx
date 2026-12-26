import { shop } from "@openmers/app"
import { Alert, Button } from "@openmers/shop-ui"
import { Copy, MessageCircle, Send } from "@openmers/shop-ui/icons"
import { useState } from "react"
import type { Line as SharedLine } from "../lib/link"
import type { Look } from "../lib/look"
import { ShareButton } from "./shareButton"
import { wordsOf } from "./words"

type Line = SharedLine & { personalized: boolean }
type Way = "whatsapp" | "device" | "copy"

/** On the cart page: makes the link, then offers the ways to pass it on. */
export default function ShareCart({
  lang,
  path,
  cart,
  loaded: look,
}: {
  lang: string
  path: string
  cart: { lines: Line[] }
  loaded: Look
}) {
  const words = wordsOf(lang)
  const [link, setLink] = useState<string>()
  const [busy, setBusy] = useState(false)
  const [copied, setCopied] = useState(false)
  const [problem, setProblem] = useState<string>()
  // what someone had written on an item is not passed on
  const lines = cart.lines.filter(({ personalized }) => !personalized)

  async function make() {
    setBusy(true)
    setProblem(undefined)
    try {
      const sent = lines.map(({ variant, quantity }) => ({ variant, quantity }))
      const { code } = await shop.run<{ code: string }>("share", { lines: sent })
      setLink(`${path}?c=${code}`)
    } catch (error) {
      setProblem((error as Error).message)
    } finally {
      setBusy(false)
    }
  }

  async function pass(by: Way) {
    if (!link) return
    setProblem(undefined)
    try {
      setCopied((await shop.share({ path: link, text: words.message, by })) === "copied")
    } catch (error) {
      setProblem((error as Error).message)
    }
  }

  if (lines.length === 0) return null
  return (
    <div className="flex flex-col gap-2">
      {link ? (
        <div className="flex flex-col gap-2">
          <Button variant="outline" onClick={() => pass("whatsapp")}>
            <MessageCircle />
            {words.whatsapp}
          </Button>
          <Button variant="outline" onClick={() => pass("device")}>
            <Send />
            {words.device}
          </Button>
          <Button variant="outline" onClick={() => pass("copy")}>
            <Copy />
            {words.copy}
          </Button>
        </div>
      ) : (
        <ShareButton look={look} label={words.share} busy={busy} onClick={make} />
      )}
      {copied ? <Alert role="status">{words.copied}</Alert> : null}
      {lines.length < cart.lines.length ? (
        <p className="text-sm text-muted-foreground">{words.personalized}</p>
      ) : null}
      {problem ? <Alert variant="destructive">{problem}</Alert> : null}
    </div>
  )
}
