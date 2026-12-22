/**
 * Amount as a person writes it in a spreadsheet → integer minor units, null when it is not clear.
 * Takes both decimal signs ("1234.50", "1.234,50"). A lone sign before three digits ("1.234") could be
 * a thousand or a fraction, so it is refused instead of guessed.
 */
export function parseAmount(value: string, currency: string): number | null {
  const format = new Intl.NumberFormat("en-US", { style: "currency", currency })
  const digits = format.resolvedOptions().maximumFractionDigits ?? 2
  const text = value.trim()
  if (!/^\d[\d.,]*$/.test(text)) return null
  const decimalAt = Math.max(text.lastIndexOf("."), text.lastIndexOf(","))
  const grouped = decimalAt === -1 ? text : text.slice(0, decimalAt)
  const fraction = decimalAt === -1 ? "" : text.slice(decimalAt + 1)
  if (fraction.length > digits) return null
  if (decimalAt !== -1 && grouped.includes(text[decimalAt] as string)) return null
  if (/[.,]/.test(grouped) && !/^\d{1,3}([.,]\d{3})+$/.test(grouped)) return null
  const minor = Number(grouped.replace(/[.,]/g, "") + fraction.padEnd(digits, "0"))
  return Number.isSafeInteger(minor) ? minor : null
}
