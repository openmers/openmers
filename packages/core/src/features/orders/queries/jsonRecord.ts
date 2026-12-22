/** A stored JSON column as an object; anything malformed or not an object is `null`. */
export function jsonRecord(v: unknown): Record<string, unknown> | null {
  if (typeof v !== "string") return null
  try {
    const parsed: unknown = JSON.parse(v)
    return parsed && typeof parsed === "object" && !Array.isArray(parsed)
      ? (parsed as Record<string, unknown>)
      : null
  } catch {
    return null
  }
}
