// The Central Bank of the Republic of Türkiye publishes the day's rates at 15:30 on working days.

export const BULLETIN_URL = "https://www.tcmb.gov.tr/kurlar/today.xml"
/** Source of these rows in `currency_rates`. */
export const BULLETIN_SOURCE = "tcmb"

const MINUTE = 60_000
/** Türkiye is at UTC+3 all year. */
const TURKEY_MS = 180 * MINUTE
/** 15:35, five minutes after the rates come out. */
const READY_MINUTE = 15 * 60 + 35

export type Bulletin = {
  /** `YYYY-MM-DD` the rates are of. */
  day: string
  /** What one unit of a currency is sold for, in lira × 10^9. */
  rates: { currency: string; rateE9: number }[]
}

/** Reads the bank's XML; throws when it is not the bulletin, so nothing half-read is stored. */
export function parseBulletin(xml: string): Bulletin {
  const date = /<Tarih_Date\b[^>]*\bTarih="(\d{2})\.(\d{2})\.(\d{4})"/.exec(xml)
  if (!date) throw new Error("the exchange rate bulletin has no date")
  const rates = [
    ...xml.matchAll(/<Currency\b[^>]*\bCurrencyCode="([A-Z]{3})"[^>]*>([\s\S]*?)<\/Currency>/g),
  ]
    .map(([, currency = "", body = ""]) => {
      const number = (tag: string) =>
        Number(new RegExp(`<${tag}>\\s*([\\d.]+)\\s*</${tag}>`).exec(body)?.[1])
      return { currency, rateE9: Math.round((number("ForexSelling") / number("Unit")) * 1e9) }
    })
    // some, such as XDR, have no selling rate
    .filter(({ rateE9 }) => Number.isSafeInteger(rateE9) && rateE9 > 0)
  if (!rates.some(({ currency }) => currency === "USD")) {
    throw new Error("the exchange rate bulletin has no rates")
  }
  return { day: `${date[3]}-${date[2]}-${date[1]}`, rates }
}

/** The newest day whose rates should be out: working days, from 15:35 in Türkiye. */
function newestDay(now: number): string {
  let time = now + TURKEY_MS - READY_MINUTE * MINUTE
  while ([0, 6].includes(new Date(time).getUTCDay())) time -= 86_400_000
  return new Date(time).toISOString().slice(0, 10)
}

/**
 * Whether to ask the bank now. `latest` is the newest day stored. Every run asks until 16:35; after
 * that once an hour, because on a public holiday there are no new rates to wait for.
 */
export function bulletinDue(now: number, latest: string | null): boolean {
  if (latest === null) return true
  if (latest >= newestDay(now)) return false
  const minute = Math.floor((now + TURKEY_MS) / MINUTE) % 1440
  return (
    (minute >= READY_MINUTE && minute < READY_MINUTE + 60) ||
    (minute - READY_MINUTE + 1440) % 60 < 5
  )
}
