/** 1-based line of the first `"key"` in a JSON text; 1 when absent (the problem is about the whole file). */
export function jsonKeyLine(content: string, key: string): number {
  const index = content.split("\n").findIndex((text) => text.includes(JSON.stringify(key)))
  return index < 0 ? 1 : index + 1
}
