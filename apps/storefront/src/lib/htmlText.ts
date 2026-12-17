// Plain-text projection of rich-text HTML for meta tags, JSON-LD and feeds.

const NAMED_ENTITIES: Record<string, string> = {
  amp: "&",
  lt: "<",
  gt: ">",
  quot: '"',
  apos: "'",
  nbsp: " ",
}

function decodeEntities(value: string): string {
  return value
    .replace(/&#x([0-9a-f]+);?/gi, (_, hex: string) =>
      String.fromCodePoint(Number.parseInt(hex, 16)),
    )
    .replace(/&#(\d+);?/g, (_, dec: string) => String.fromCodePoint(Number.parseInt(dec, 10)))
    .replace(/&([a-z]+);?/gi, (match, name: string) => NAMED_ENTITIES[name.toLowerCase()] ?? match)
}

/** Strips markup and decodes basic entities to single-line text; plain text passes through. */
export function htmlToText(html: string): string {
  if (!html.includes("<") && !html.includes("&")) return html.trim()
  const withoutDropped = html.replace(
    /<(script|style|svg|math|iframe|object|embed|template|noscript)\b[\s\S]*?<\/\1\s*>/gi,
    " ",
  )
  const text = withoutDropped.replace(/<br\s*\/?>/gi, " ").replace(/<\/?[a-zA-Z][^>]*>/g, " ")
  return decodeEntities(text).replace(/\s+/g, " ").trim()
}
