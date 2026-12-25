import { shop } from "@openmers/app"
import { Alert, Button, Text } from "@openmers/ui"
import { Copy, MessageCircle, Send } from "@openmers/ui/icons"
import { useEffect, useState } from "react"
import { type Look, ShareButton } from "./shareButton"
import { wordsOf } from "./words"

type Line = { variant: string; quantity: number; personalized: boolean }
type Way = "whatsapp" | "device" | "copy"

/** On the cart page: makes the link, then offers the ways to pass it on. */
export default function ShareCart({
  lang,
  path,
  cart,
}: {
  lang: string
  path: string
  cart: { lines: Line[] }
}) {
  const words = wordsOf(lang)
  const [look, setLook] = useState<Look>()
  const [link, setLink] = useState<string>()
  const [busy, setBusy] = useState(false)
  const [copied, setCopied] = useState(false)
  const [problem, setProblem] = useState<string>()
  useEffect(() => {
    shop
      .run("look")
      .then((saved) => setLook(saved as Look))
      .catch((error: Error) => setProblem(error.message))
  }, [])

  // what someone had written on an item is not passed on
  const lines = cart.lines.filter(({ personalized }) => !personalized)

  async function make() {
    setBusy(true)
    setProblem(undefined)
    try {
      const sent = lines.map(({ variant, quantity }) => ({ variant, quantity }))
      const { code } = (await shop.run("share", { lines: sent })) as { code: string }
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

  if (lines.length === 0 || !look) return problem ? <Alert variant="error">{problem}</Alert> : null
  return (
    <div className="flex flex-col gap-2 p-1">
      {link ? (
        <div className="flex flex-col gap-2">
          <Button variant="secondary" onClick={() => pass("whatsapp")}>
            <MessageCircle />
            {words.whatsapp}
          </Button>
          <Button variant="secondary" onClick={() => pass("device")}>
            <Send />
            {words.device}
          </Button>
          <Button variant="secondary" onClick={() => pass("copy")}>
            <Copy />
            {words.copy}
          </Button>
        </div>
      ) : (
        <ShareButton look={look} label={words.share} busy={busy} onClick={make} />
      )}
      {copied ? <Alert variant="success">{words.copied}</Alert> : null}
      {lines.length < cart.lines.length ? (
        <Text size="small" className="text-muted-foreground">
          {words.personalized}
        </Text>
      ) : null}
      {problem ? <Alert variant="error">{problem}</Alert> : null}
    </div>
  )
}
