/** `JSON.parse` for stored columns: a corrupt value yields `fallback` instead of throwing. */
export function parseJsonOr<T>(text: string, fallback: T): T {
  try {
    return JSON.parse(text) as T
  } catch {
    return fallback
  }
}
