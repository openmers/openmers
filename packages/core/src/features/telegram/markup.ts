/** The few tags Telegram knows, and the ones an editor writes for them. */
const MARKS: Record<string, string> = {
  b: "b",
  strong: "b",
  h1: "b",
  h2: "b",
  h3: "b",
  h4: "b",
  h5: "b",
  h6: "b",
  i: "i",
  em: "i",
  u: "u",
  ins: "u",
  s: "s",
  strike: "s",
  del: "s",
  code: "code",
}
const BLOCK = /^(p|div|h[1-6]|li|ul|ol|blockquote|tr)$/
const TOKEN = /<(\/?)([a-z][a-z0-9]*)\b((?:"[^"]*"|'[^']*'|[^>"'])*)>|\n|[^<\n]+|</gi
/** In HTML the line ends where the paragraph does, not once more at the line break behind it. */
const BLOCK_END = /(<\/(?:p|div|h[1-6]|li|ul|ol|blockquote)>)\r?\n/gi
const ADDRESS = /\shref=(?:"([^"]*)"|'([^']*)')/i
const BULLET = "• "

const textOf = (written: string) =>
  written
    .replace(/&nbsp;|\u00a0/g, " ")
    .replace(/&(?!(?:amp|lt|gt|quot|#\d{1,7});)/g, "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")

/**
 * Text of an editor, or one typed by hand → what Telegram takes: one line per paragraph, with only
 * the tags it knows. Every piece closes its own tags, so a line can be left out or cut off.
 */
export function telegramMarkup(html: string): string {
  const lines = [""]
  const open: { tag: string; start: string; end: string }[] = []
  let empty = true
  const add = (text: string) => {
    lines[lines.length - 1] += text
    empty = false
  }
  const breakLine = () => {
    lines.push("")
    empty = true
  }
  for (const [written, slash, name, rest = ""] of html.replace(BLOCK_END, "$1").matchAll(TOKEN)) {
    if (written === "\n") {
      breakLine()
      continue
    }
    if (name === undefined) {
      const starts = open.map(({ start }) => start).join("")
      const ends = open.map(({ end }) => end).reverse()
      add(`${starts}${textOf(written)}${ends.join("")}`)
      continue
    }
    const tag = name.toLowerCase()
    if (tag === "br") breakLine()
    if (BLOCK.test(tag)) {
      const inList = tag === "li" || tag === "ul" || tag === "ol" || tag === "tr"
      if (slash ? !inList || !empty : !empty && lines.at(-1) !== BULLET) breakLine()
      if (!slash && tag === "li") add(BULLET)
    }
    if (slash) {
      const at = open.findLastIndex((one) => one.tag === tag)
      if (at >= 0) open.splice(at, 1)
      continue
    }
    const mark = MARKS[tag]
    if (mark && !open.some(({ start }) => start === `<${mark}>`))
      open.push({ tag, start: `<${mark}>`, end: `</${mark}>` })
    const [, double, single] = (tag === "a" && ADDRESS.exec(rest)) || []
    const href = double ?? single ?? ""
    // Telegram refuses a message with an address it cannot open.
    if (/^(https?|mailto|tg):/i.test(href) && !open.some((one) => one.tag === "a"))
      open.push({ tag, start: `<a href="${textOf(href).replaceAll('"', "&quot;")}">`, end: "</a>" })
  }
  return lines
    .map((line) => line.trimEnd())
    .join("\n")
    .replace(/\n{3,}/g, "\n\n")
    .trim()
}
