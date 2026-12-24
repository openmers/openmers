import { m } from "../paraglide/messages.js"
import { getLocale } from "../paraglide/runtime.js"

type Inputs = Record<string, string>
type Message = (inputs: Inputs, options?: { locale: "en" }) => string
type Known = { message: Message; pattern?: RegExp; names: string[] }

const HOLE = /«(\w)»/g
// Every hole reads as its own marked name, so the English text shows where the values stand.
const holes = new Proxy({} as Inputs, { get: (_, name) => `«${String(name)}»` })

let exact: Map<string, Known> | undefined
let patterns: Known[] = []

/** The `server_*` messages by the English text the server sends; read once, on the first need. */
function load(): Map<string, Known> {
  if (exact) return exact
  exact = new Map()
  for (const [key, value] of Object.entries(m)) {
    if (!key.startsWith("server_")) continue
    const message = value as unknown as Message
    const english = message(holes, { locale: "en" })
    const names = [...english.matchAll(HOLE)].map((match) => match[1] ?? "")
    const source = english.replace(/[.*+?^${}()|[\]\\]/g, "\\$&").replace(HOLE, "(.+?)")
    const known: Known = { message, names, pattern: new RegExp(`^${source}$`, "s") }
    if (names.length === 0) exact.set(english, known)
    else patterns.push(known)
  }
  // The longest text first: a short one with a hole could swallow it.
  patterns = patterns.sort((a, b) => String(b.pattern).length - String(a.pattern).length)
  return exact
}

/** A sentence the server wrote in English, in the panel's language; `undefined` when we have none. */
export function serverText(text: string): string | undefined {
  if (getLocale() === "en") return text
  const known = load().get(text)
  if (known) return known.message({})
  for (const { pattern, names, message } of patterns) {
    const values = pattern?.exec(text)
    if (values)
      return message(Object.fromEntries(names.map((name, i) => [name, values[i + 1] ?? ""])))
  }
}

/** The same for a label, which is shown as the server wrote it when we have no text for it. */
export const serverLabel = (text: string): string => serverText(text) ?? text
