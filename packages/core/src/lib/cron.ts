// Tiny 5-field cron matcher (UTC): `*`, numbers, lists, ranges and `*/n` steps.
const FIELDS = [
  { min: 0, max: 59 },
  { min: 0, max: 23 },
  { min: 1, max: 31 },
  { min: 1, max: 12 },
  // 0 and 7 are both Sunday.
  { min: 0, max: 7 },
] as const

function parseField(field: string, min: number, max: number): Set<number> | null {
  const out = new Set<number>()
  for (const part of field.split(",")) {
    if (!part) return null
    const [base, stepText, extra] = part.split("/")
    if (extra !== undefined || base === undefined) return null
    let step = 1
    if (stepText !== undefined) {
      if (!/^\d+$/.test(stepText) || Number(stepText) < 1) return null
      step = Number(stepText)
    }
    let start: number
    let end: number
    if (base === "*") {
      start = min
      end = max
    } else if (base.includes("-")) {
      const [a, b, more] = base.split("-")
      if (more !== undefined || !/^\d+$/.test(a ?? "") || !/^\d+$/.test(b ?? "")) return null
      start = Number(a)
      end = Number(b)
    } else {
      if (!/^\d+$/.test(base)) return null
      start = Number(base)
      end = stepText !== undefined ? max : start
    }
    if (start < min || end > max || start > end) return null
    for (let value = start; value <= end; value += step) out.add(value)
  }
  return out
}

/** Whether one cron field (0 = minute ... 4 = day of week) parses to at least one valid value. */
export function isValidCronField(field: string, index: number): boolean {
  const spec = FIELDS[index]
  return spec !== undefined && parseField(field, spec.min, spec.max) !== null
}

/** Whether all five fields of a cron expression can match something. */
export function isValidCron(expression: string): boolean {
  const parts = expression.trim().split(/\s+/)
  return parts.length === FIELDS.length && parts.every(isValidCronField)
}

/** The instant whose UTC fields read like the wall clock of `timeZone`; an unknown zone reads as UTC. */
export function wallClock(when: number, timeZone: string): number {
  try {
    const parts = new Intl.DateTimeFormat("sv-SE", {
      timeZone,
      dateStyle: "short",
      timeStyle: "medium",
    }).format(when)
    return Date.parse(`${parts.replace(" ", "T")}Z`)
  } catch {
    return when
  }
}

/** Whether a 5-field cron expression matches the given instant (UTC). Invalid expressions never match. */
export function matchesCron(expression: string, when: number | Date): boolean {
  const parts = expression.trim().split(/\s+/).filter(Boolean)
  if (parts.length !== 5) return false
  const date = when instanceof Date ? when : new Date(when)
  if (Number.isNaN(date.getTime())) return false
  const values = [
    date.getUTCMinutes(),
    date.getUTCHours(),
    date.getUTCDate(),
    date.getUTCMonth() + 1,
    date.getUTCDay(),
  ]
  const sets: Set<number>[] = []
  for (let i = 0; i < FIELDS.length; i += 1) {
    const spec = FIELDS[i]
    const field = parts[i]
    if (spec === undefined || field === undefined) return false
    const set = parseField(field, spec.min, spec.max)
    if (!set) return false
    if (i === 4 && set.has(7)) set.add(0)
    sets.push(set)
  }
  const [minute, hour, dom, month, dow] = sets as [
    Set<number>,
    Set<number>,
    Set<number>,
    Set<number>,
    Set<number>,
  ]
  const domField = parts[2]
  const dowField = parts[4]
  const domWild = domField === "*" || domField?.startsWith("*/") === true
  const dowWild = dowField === "*" || dowField?.startsWith("*/") === true
  if (!minute.has(values[0] ?? -1) || !hour.has(values[1] ?? -1) || !month.has(values[3] ?? -1))
    return false
  const domOk = dom.has(values[2] ?? -1)
  const dowOk = dow.has(values[4] ?? -1)
  if (domWild && dowWild) return true
  if (domWild) return dowOk
  if (dowWild) return domOk
  return domOk || dowOk
}

/** UTC minute key used as the cron run period key (`2026-01-02T03:04`). */
export function utcMinuteKey(when: number): string {
  return new Date(when).toISOString().slice(0, 16)
}
