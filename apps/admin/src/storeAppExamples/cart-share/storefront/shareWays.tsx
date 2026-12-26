import { shop } from "@openmers/app"
import { Alert, Button } from "@openmers/shop-ui"
import { Copy, MessageCircle, Send } from "@openmers/shop-ui/icons"
import { useState } from "react"
import type { Words } from "./words"

const WAYS = [
  ["whatsapp", MessageCircle],
  ["device", Send],
  ["copy", Copy],
] as const

/** The ways to pass a finished link on. */
export function ShareWays({ link, words }: { link: string; words: Words }) {
  const [copied, setCopied] = useState(false)
  const [problem, setProblem] = useState<string>()

  async function pass(by: (typeof WAYS)[number][0]) {
    setProblem(undefined)
    try {
      setCopied((await shop.share({ path: link, text: words.message, by })) === "copied")
    } catch (error) {
      setProblem((error as Error).message)
    }
  }

  return (
    <>
      {WAYS.map(([by, Icon]) => (
        <Button key={by} variant="outline" onClick={() => pass(by)}>
          <Icon />
          {words[by]}
        </Button>
      ))}
      {copied ? <Alert role="status">{words.copied}</Alert> : null}
      {problem ? <Alert variant="destructive">{problem}</Alert> : null}
    </>
  )
}
