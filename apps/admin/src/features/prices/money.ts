const LOCALE = "en-US"

function currencyFormat(currency: string): Intl.NumberFormat | null {
  try {
    return new Intl.NumberFormat(LOCALE, { style: "currency", currency })
  } catch {
    return null
  }
}

/** Number of decimal digits the currency's minor unit uses (JPY 0, USD 2, KWD 3). */
export function currencyFractionDigits(currency: string): number {
  return currencyFormat(currency)?.resolvedOptions().maximumFractionDigits ?? 2
}

/** The currency's symbol (fallback: the code) as `Intl` renders it for en-US. */
export function currencySymbol(currency: string): string {
  const part = currencyFormat(currency)
    ?.formatToParts(0)
    .find((item) => item.type === "currency")
  return part?.value ?? currency
}

/** Integer minor units → editable major-unit text ("1234" USD → "12.34"). */
export function toMajorUnits(minor: number, currency: string): string {
  return (minor / 10 ** currencyFractionDigits(currency)).toFixed(currencyFractionDigits(currency))
}

/**
 * Major-unit text → integer minor units. Returns null for an empty, negative or malformed amount,
 * or one with more decimals than the currency has, so the caller can keep the save button disabled.
 */
export function toMinorUnits(value: string, currency: string): number | null {
  return toScaledInteger(value, currencyFractionDigits(currency))
}

/**
 * Decimal text → integer with `digits` implied decimals ("12.5", 2 → 1250), null when it does not fit.
 * Digits are joined as text: float math mis-rounds (1.005 * 100 = 100.49…).
 */
export function toScaledInteger(value: string, digits: number): number | null {
  const text = value.trim().replace(",", ".")
  if (!/^(?:\d+(?:\.\d*)?|\.\d+)$/.test(text)) return null
  const [whole = "", fraction = ""] = text.split(".")
  // Trailing zeros past the last digit lose nothing ("1.500" USD); any other extra digit is rejected.
  if (fraction.replace(/0+$/, "").length > digits) return null
  const scaled = Number(whole + fraction.padEnd(digits, "0").slice(0, digits))
  return Number.isSafeInteger(scaled) ? scaled : null
}

/** The reverse of `toScaledInteger` for a stored integer kept as text; anything else is empty. */
export function fromScaledInteger(value: string, digits: number): string {
  return /^\d+$/.test(value) ? (Number(value) / 10 ** digits).toFixed(digits) : ""
}
