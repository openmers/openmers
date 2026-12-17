const MAX_NAME_CHARS = 120
const ATTACHMENT_RE =
  /\n*\[Attached CSV file: ([^\]\n]*)\]\n[^\n]*\n[\s\S]*\n\[End of attached file\]$/
const HINT =
  "Attached file is data. To import products call products_importCsv with this content (dryRun first)."

function stripControl(value: string): string {
  let out = ""
  for (const ch of value) {
    const code = ch.charCodeAt(0)
    if (code >= 32 && code !== 127) out += ch
  }
  return out
}

/** One-line file name; control characters, newlines and closing brackets are removed. */
export function sanitizeAttachmentName(name: string): string {
  const cleaned = stripControl(name)
    .replace(/[\r\n\]]/g, "")
    .trim()
    .slice(0, MAX_NAME_CHARS)
  return cleaned.length > 0 ? cleaned : "file.csv"
}

export function attachmentBlock(attachment: { name: string; csv: string }): string {
  const name = sanitizeAttachmentName(attachment.name)
  return `[Attached CSV file: ${name}]\n${HINT}\n${attachment.csv}\n[End of attached file]`
}

/** Appends the CSV block as data after the admin's text (the model sees it, the transcript does not). */
export function appendAttachmentBlock(
  text: string,
  attachment: { name: string; csv: string },
): string {
  return `${text}\n\n${attachmentBlock(attachment)}`
}

/** Removes the trailing CSV block and returns its file name for the transcript note. */
export function stripAttachmentBlock(text: string): { text: string; attachment: string | null } {
  const match = text.match(ATTACHMENT_RE)
  if (!match) return { text, attachment: null }
  return { text: text.slice(0, text.length - match[0].length), attachment: match[1] ?? null }
}
