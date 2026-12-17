function stripControl(value: string): string {
  let out = ""
  for (const ch of value) {
    const code = ch.charCodeAt(0)
    if (code >= 32 && code !== 127) out += ch
  }
  return out
}
const MARKER_PREFIX = "[Admin page open: "
const MARKER_RE = /\n*\[Admin page open: ([^\n]*)\]$/
const ELEMENT_MARKER_RE = /\n*\[Store element selected: [^\n]*\]$/

/** One-line data marker; strip control characters and keep the length bounded. */
export function sanitizePagePath(path: string): string {
  return stripControl(path).trim().slice(0, 200)
}

export function pageMarker(path: string): string {
  return `${MARKER_PREFIX}${sanitizePagePath(path)}]`
}

/** Appends the page marker to the stored user content (the model sees it, the transcript does not). */
export function appendPageMarker(text: string, path: string): string {
  return `${text}\n\n${pageMarker(path)}`
}

/** Path of the trailing page marker in a stored user message, or null when there is none. */
export function lastPageMarker(content: unknown): string | null {
  if (typeof content !== "string") return null
  const match = content.match(MARKER_RE)
  return match?.[1] ?? null
}

/** Removes the trailing context markers so the transcript shows the admin's own text. */
export function stripPageMarker(text: string): string {
  let out = text
  for (;;) {
    const next = out.replace(MARKER_RE, "").replace(ELEMENT_MARKER_RE, "")
    if (next === out) return out
    out = next
  }
}

export type PageElement = { selector: string; text: string; path: string }

/** Element marker fields stay one line and cannot close the bracket early. */
function sanitizeElementPart(value: string, max: number): string {
  return stripControl(value)
    .replace(/[\r\n]/g, "")
    .replace(/\]/g, "")
    .trim()
    .slice(0, max)
}

export function elementMarker(element: PageElement): string {
  const selector = sanitizeElementPart(element.selector, 200)
  const text = sanitizeElementPart(element.text, 80)
  const path = sanitizeElementPart(element.path, 200)
  return `[Store element selected: ${selector} text: "${text}" on ${path}]`
}

/** Appends the picked element line every time it is sent. */
export function appendElementMarker(text: string, element: PageElement): string {
  return `${text}\n\n${elementMarker(element)}`
}
