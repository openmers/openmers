import { FIELD_LABELS } from "./mailFieldLabels"

/** A stretch of text a person can rewrite; what a mail fills in stands in it as `{Customer name}`. */
export type Words = { text: string; optional: boolean }
type Part = {
  source: string
  words?: Words & { fields: Map<string, string>; around: [string, string] }
}

const PIECES = new RegExp(
  [
    String.raw`<(strong|b|em|i)>\s*\{\{\s*(?!else\b)([\w.]+)\s*\}\}\s*</\1>`,
    String.raw`\{\{\s*(?!else\b)([\w.]+)\s*\}\}`,
    String.raw`<(?:style|title)\b[\s\S]*?</(?:style|title)>|<!--[\s\S]*?-->|<[^>]*>|\{\{[^}]*\}\}`,
    String.raw`[^<{]+|[<{]`,
  ].join("|"),
  "gi",
)

const label = (name: string) => FIELD_LABELS[name] ?? name

function decode(html: string): string {
  const field = document.createElement("textarea")
  field.innerHTML = html
  return field.value
}

const encode = (text: string) =>
  text.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;")

/** The HTML of a mail as markup and the words between it; joined again it is the same HTML. */
export function splitMail(html: string): Part[] {
  const parts: Part[] = []
  let run = { source: "", text: "", fields: new Map<string, string>() }
  let depth = 0
  const close = () => {
    const text = run.text.replace(/\s+/g, " ").trim()
    const written = /\p{L}/u.test(text.replace(/\{[^}]*\}/g, ""))
    const around: [string, string] = [
      run.source.match(/^\s*/)?.[0] ?? "",
      run.source.match(/\s*$/)?.[0] ?? "",
    ]
    const words = written ? { text, optional: depth > 0, fields: run.fields, around } : undefined
    if (run.source) parts.push({ source: run.source, words })
    run = { source: "", text: "", fields: new Map() }
  }
  for (const match of html.matchAll(PIECES)) {
    const [source, , bold, plain] = match
    const name = bold ?? plain
    if (name) {
      run.fields.set(label(name), source)
      run.text += `{${label(name)}}`
      run.source += source
    } else if (source.length > 1 && /^(<|\{\{)/.test(source)) {
      close()
      if (/^\{\{\s*#if/.test(source)) depth++
      if (/^\{\{\s*\/if/.test(source)) depth--
      parts.push({ source })
    } else {
      run.text += decode(source)
      run.source += source
    }
  }
  close()
  return parts
}

/** The part with its words changed: markup typed by a person stays text, a new line is a `<br>`. */
export function rewrite(part: Part, text: string): Part {
  if (!part.words) return part
  const { fields, around } = part.words
  const names = new Map(Object.entries(FIELD_LABELS).map(([name, shown]) => [shown, name]))
  const body = encode(text)
    .replace(/\r?\n/g, "<br>")
    .replace(/\{([^{}]+)\}/g, (typed, shown: string) => {
      const name = names.get(shown)
      return fields.get(shown) ?? (name ? `{{ ${name} }}` : typed)
    })
  return { source: around[0] + body + around[1], words: { ...part.words, text } }
}

export const joinMail = (parts: readonly Part[]) => parts.map((part) => part.source).join("")

/** A subject is plain text, so only its fields change their look. */
export const readSubject = (subject: string) =>
  subject.replace(/\{\{\s*([\w.]+)\s*\}\}/g, (typed, name: string) =>
    FIELD_LABELS[name] ? `{${FIELD_LABELS[name]}}` : typed,
  )

export function writeSubject(text: string): string {
  const names = new Map(Object.entries(FIELD_LABELS).map(([name, shown]) => [shown, name]))
  return text.replace(/(?<!\{)\{([^{}]+)\}(?!\})/g, (typed, shown: string) => {
    const name = names.get(shown)
    return name ? `{{ ${name} }}` : typed
  })
}
