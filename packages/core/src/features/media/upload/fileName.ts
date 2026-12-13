const MAX_FILE_NAME = 255
const CONTROL_CHARS = /\p{Cc}/gu

/**
 * The display name of an uploaded file: the last path segment only, without control characters and
 * capped for the column. A name that reduces to nothing (or a dot segment) is stored as `null`.
 */
export function sanitizeFileName(value: string | null | undefined): string | null {
  if (!value) return null
  const base = value.replaceAll("\\", "/").split("/").at(-1) ?? ""
  const clean = base.replace(CONTROL_CHARS, "").trim().slice(0, MAX_FILE_NAME)
  if (!clean || clean === "." || clean === "..") return null
  return clean
}
