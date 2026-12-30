/** `5551112233` for a number in Türkiye, `null` for one elsewhere. */
export const localNumber = (e164: string): string | null =>
  /^\+90\d{10}$/.test(e164) ? e164.slice(3) : null

/** What someone typed as E.164; a number without its country is one in Türkiye. */
export function toE164(typed: string): string | null {
  const digits = typed.replace(/[\s().-]/g, "").replace(/^00/, "+")
  if (/^\+[1-9]\d{7,14}$/.test(digits)) return digits
  const [, local] = /^(?:0|90)?(5\d{9})$/.exec(digits) ?? []
  return local ? `+90${local}` : null
}

/** `+90555•••33`: enough to recognise a customer, too little to call them. */
export const masked = (e164: string) => `${e164.slice(0, 6)}•••${e164.slice(-2)}`
