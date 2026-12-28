import { z } from "zod"

const isRecord = (value: unknown): value is Record<string, unknown> =>
  value !== null && typeof value === "object" && !Array.isArray(value)

function compare(sent: unknown, read: unknown, path: string[]): string[] {
  if (Array.isArray(sent) && Array.isArray(read) && sent.length === read.length) {
    return sent.flatMap((item, index) => compare(item, read[index], [...path, String(index)]))
  }
  if (!isRecord(sent) || !isRecord(read)) return []
  return Object.entries(sent).flatMap(([key, value]) => {
    if (Object.hasOwn(read, key)) return compare(value, read[key], [...path, key])
    return value === undefined ? [] : [[...path, key].join(".")]
  })
}

/**
 * Fields of an input that the shop does not know and would drop without a word. Whoever sent one would then
 * report something as done, or as filtered, that never happened. `null` when there is none.
 */
export async function ignoredKeys(schema: unknown, input: unknown): Promise<string | null> {
  if (!(schema instanceof z.ZodType)) return null
  const parsed = await schema.safeParseAsync(input)
  const names = parsed.success ? compare(input, parsed.data, []) : []
  if (names.length === 0) return null
  const known = schema instanceof z.ZodObject ? Object.keys(schema.shape) : []
  const list = known.length > 0 ? ` This call takes: ${known.join(", ")}.` : ""
  return `the shop does not know ${names.map((name) => `"${name}"`).join(", ")}; nothing was done.${list}`
}
