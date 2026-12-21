import {
  ALLOWED_TAGS,
  COLOR,
  DROP_CONTENT_TAGS,
  IMAGE_SCHEMES,
  LINK_SCHEMES,
  NAMED_ENTITIES,
  TEXT_ALIGN,
  VOID_TAGS,
} from "./sanitizeRules"

/** Out-of-range or surrogate code points become U+FFFD so decoding never throws. */
function fromCodePoint(code: number): string {
  if (code > 0x10ffff || (code >= 0xd800 && code <= 0xdfff)) return "\ufffd"
  return String.fromCodePoint(code)
}

function decodeEntities(value: string): string {
  return value
    .replace(/&#x([0-9a-f]+);?/gi, (_, hex: string) => fromCodePoint(Number.parseInt(hex, 16)))
    .replace(/&#(\d+);?/g, (_, dec: string) => fromCodePoint(Number.parseInt(dec, 10)))
    .replace(/&([a-z]+);?/gi, (match, name: string) => NAMED_ENTITIES[name.toLowerCase()] ?? match)
}

function escapeAttr(value: string): string {
  return value
    .replace(/&/g, "&amp;")
    .replace(/"/g, "&quot;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
}

function escapeText(value: string): string {
  return value.replace(/</g, "&lt;").replace(/>/g, "&gt;")
}

/** Returns a safe URL or null; control characters and entities cannot hide a scheme. */
function safeUrl(value: string, image: boolean): string | null {
  const trimmed = value.trim()
  if (trimmed.length === 0) return null
  let compact = ""
  for (const char of trimmed) {
    const code = char.codePointAt(0) ?? 0
    if (code > 0x20 && code !== 0x7f) compact += char.toLowerCase()
  }
  const colon = compact.indexOf(":")
  const boundary = compact.search(/[/?#]/)
  if (colon !== -1 && (boundary === -1 || colon < boundary)) {
    const scheme = compact.slice(0, colon)
    const allowed = image ? IMAGE_SCHEMES : LINK_SCHEMES
    if (!allowed.has(scheme)) return null
  }
  return trimmed
}

function safeStyle(value: string): string | null {
  const kept: string[] = []
  for (const declaration of value.split(";")) {
    const at = declaration.indexOf(":")
    if (at === -1) continue
    const property = declaration.slice(0, at).trim().toLowerCase()
    const raw = declaration.slice(at + 1).trim()
    if (property === "text-align" && TEXT_ALIGN.has(raw.toLowerCase())) {
      kept.push(`text-align: ${raw.toLowerCase()}`)
    } else if (property === "color" && COLOR.test(raw)) {
      kept.push(`color: ${raw}`)
    }
  }
  return kept.length > 0 ? kept.join("; ") : null
}

type ParsedAttrs = Record<string, string>

function parseAttrs(raw: string): ParsedAttrs {
  const attrs: ParsedAttrs = {}
  let index = 0
  while (index < raw.length) {
    while (index < raw.length && /[\s/]/.test(raw[index] ?? "")) index++
    if (index >= raw.length) break
    const nameMatch = /^[a-zA-Z_:][-a-zA-Z0-9_:.]*/.exec(raw.slice(index))
    if (!nameMatch) {
      index++
      continue
    }
    const name = nameMatch[0].toLowerCase()
    index += nameMatch[0].length
    while (index < raw.length && /\s/.test(raw[index] ?? "")) index++
    let value = ""
    if (raw[index] === "=") {
      index++
      while (index < raw.length && /\s/.test(raw[index] ?? "")) index++
      const quote = raw[index]
      if (quote === '"' || quote === "'") {
        index++
        const end = raw.indexOf(quote, index)
        value = end === -1 ? raw.slice(index) : raw.slice(index, end)
        index = end === -1 ? raw.length : end + 1
      } else {
        const start = index
        while (index < raw.length && !/[\s>]/.test(raw[index] ?? "")) index++
        value = raw.slice(start, index)
      }
    }
    attrs[name] = decodeEntities(value)
  }
  return attrs
}

function serializeTag(name: string, attrs: ParsedAttrs, selfClosing: boolean): string {
  const out: string[] = []
  const push = (key: string, value: string) => out.push(`${key}="${escapeAttr(value)}"`)
  if (name === "a") {
    const href = attrs.href === undefined ? null : safeUrl(attrs.href, false)
    if (href !== null) push("href", href)
    if (attrs.target === "_blank") push("target", "_blank")
    push("rel", "noopener noreferrer")
  } else if (name === "img") {
    const src = attrs.src === undefined ? null : safeUrl(attrs.src, true)
    if (src !== null) push("src", src)
    if (attrs.alt !== undefined) push("alt", attrs.alt)
    for (const dimension of ["width", "height"] as const) {
      const raw = attrs[dimension]
      if (raw !== undefined && /^\d{1,5}$/.test(raw.trim())) push(dimension, raw.trim())
    }
  } else if (name === "span" || name === "p") {
    if (attrs.style !== undefined) {
      const style = safeStyle(attrs.style)
      if (style !== null) push("style", style)
    }
  }
  const suffix = selfClosing && VOID_TAGS.has(name) ? " />" : ">"
  return `<${name}${out.length > 0 ? ` ${out.join(" ")}` : ""}${suffix}`
}

function skipDroppedContent(html: string, from: number, name: string): number {
  const tagPattern = /<\/?([a-zA-Z][\w:-]*)\b[^>]*>/g
  tagPattern.lastIndex = from
  let depth = 1
  for (let match = tagPattern.exec(html); match !== null; match = tagPattern.exec(html)) {
    const inner = (match[1] ?? "").toLowerCase()
    if (inner !== name) continue
    if (match[0].startsWith("</")) depth--
    else if (!match[0].endsWith("/>")) depth++
    if (depth === 0) return tagPattern.lastIndex
  }
  return html.length
}

/** Sanitizes rich-text HTML with a fixed allow-list; plain text without tags is returned as-is. */
export function sanitizeHtml(source: string): string {
  if (!source.includes("<")) return source
  let out = ""
  let index = 0
  while (index < source.length) {
    const lt = source.indexOf("<", index)
    if (lt === -1) {
      out += escapeText(source.slice(index))
      break
    }
    if (lt > index) out += escapeText(source.slice(index, lt))
    if (source.startsWith("<!--", lt)) {
      const end = source.indexOf("-->", lt + 4)
      index = end === -1 ? source.length : end + 3
      continue
    }
    if (source.startsWith("<!", lt) || source.startsWith("<?", lt)) {
      const end = source.indexOf(">", lt + 2)
      index = end === -1 ? source.length : end + 1
      continue
    }
    const closing = source[lt + 1] === "/"
    const nameStart = closing ? lt + 2 : lt + 1
    const nameMatch = /^[a-zA-Z][a-zA-Z0-9:-]*/.exec(source.slice(nameStart))
    if (!nameMatch) {
      out += "&lt;"
      index = lt + 1
      continue
    }
    const name = nameMatch[0].toLowerCase()
    const afterName = nameStart + nameMatch[0].length
    let tagEnd = afterName
    let quote: string | null = null
    while (tagEnd < source.length) {
      const char = source[tagEnd]
      if (quote !== null) {
        if (char === quote) quote = null
      } else if (char === '"' || char === "'") {
        quote = char
      } else if (char === ">") {
        break
      }
      tagEnd++
    }
    if (tagEnd >= source.length) {
      out += "&lt;"
      index = lt + 1
      continue
    }
    const rawInside = source.slice(afterName, tagEnd)
    const selfClosing = rawInside.trimEnd().endsWith("/")
    const attrSource = selfClosing ? rawInside.replace(/\/\s*$/, "") : rawInside
    index = tagEnd + 1
    if (closing) {
      if (ALLOWED_TAGS.has(name) && !VOID_TAGS.has(name)) out += `</${name}>`
      continue
    }
    if (DROP_CONTENT_TAGS.has(name)) {
      index = skipDroppedContent(source, index, name)
      continue
    }
    if (!ALLOWED_TAGS.has(name)) continue
    out += serializeTag(name, parseAttrs(attrSource), selfClosing)
    if (!VOID_TAGS.has(name) && selfClosing) out += `</${name}>`
  }
  return out
}

/** Rich text on its way to a client: sanitised again, so a row written past the services is safe too. */
export function safeDescription(value: string | null): string | null {
  return value === null ? null : sanitizeHtml(value)
}

/** Page/post body: HTML is sanitised; a legacy Markdown body stays as is (its renderer escapes HTML). */
export function safeBody(value: string): string {
  return value.trimStart().startsWith("<") ? sanitizeHtml(value) : value
}
