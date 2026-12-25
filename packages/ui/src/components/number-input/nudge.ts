type Limits = { min?: number; max?: number; step?: number }

/** "12,5" is a number too: people write the comma of their language. */
const parse = (text: string) => Number(text.trim().replace(",", "."))

/**
 * The text after `steps` presses of plus (or minus, below 0). Keeps the decimals and the comma that
 * were typed; text that is not a number stays as it is.
 */
export function nudge(
  text: string,
  steps: number,
  { min = Number.NEGATIVE_INFINITY, max = Number.POSITIVE_INFINITY, step = 1 }: Limits,
): string {
  const now = parse(text)
  if (Number.isNaN(now)) return text
  // The first press on an empty field with a lower limit gives that limit.
  const next = text.trim() === "" && min > 0 ? min : now + steps * step
  // A typed number beyond a limit is not pulled back by a press in the same direction.
  const clamped = Math.min(Math.max(max, now), Math.max(Math.min(min, now), next))
  const decimals = Math.max(
    text.split(/[.,]/)[1]?.length ?? 0,
    String(step).split(".")[1]?.length ?? 0,
  )
  const written = clamped.toFixed(decimals)
  return text.includes(",") ? written.replace(".", ",") : written
}

export function atLimit(text: unknown, direction: 1 | -1, { min, max }: Limits): boolean {
  if (typeof text !== "string" && typeof text !== "number") return false
  if (String(text).trim() === "") return false
  const now = parse(String(text))
  return direction === 1 ? max !== undefined && now >= max : min !== undefined && now <= min
}
