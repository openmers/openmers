/** Local `YYYY-MM-DDTHH:mm` for a datetime-local input; empty for an unset date. */
export function dateInput(ms: number | null | undefined): string {
  if (ms === null || ms === undefined) return ""
  const local = ms - new Date(ms).getTimezoneOffset() * 60_000
  return new Date(local).toISOString().slice(0, 16)
}

export function dateMs(value: string): number | null {
  const trimmed = value.trim()
  if (trimmed === "") return null
  const parsed = Date.parse(trimmed)
  return Number.isNaN(parsed) ? null : parsed
}
