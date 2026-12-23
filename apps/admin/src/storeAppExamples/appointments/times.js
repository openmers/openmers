// Times are the shop's own clock, written "2026-12-24 09:00": they sort and compare as text.
const DAYS_AHEAD = 14

/** The shop's clock now, or `minutes` from now. */
export async function clock(store, minutes = 0) {
  const { timeZone } = await store("shop")
  const at = new Date(Date.now() + minutes * 60_000)
  return at.toLocaleString("sv-SE", { timeZone }).slice(0, 16)
}

/** A date some days later; counted in UTC, so a change of the clocks does not matter. */
export const addDays = (date, days) =>
  new Date(Date.parse(`${date}T00:00:00Z`) + days * 86_400_000).toISOString().slice(0, 10)

const minutesOf = (time) => Number(time.slice(0, 2)) * 60 + Number(time.slice(3))
const text = (minutes) =>
  `${String(Math.floor(minutes / 60)).padStart(2, "0")}:${String(minutes % 60).padStart(2, "0")}`

/** Every start time a service offers from `now` on, taken or not. */
export function offered(service, now) {
  const today = now.slice(0, 10)
  const starts = []
  for (let day = 0; day < DAYS_AHEAD; day += 1) {
    const date = addDays(today, day)
    const hours = service.hours[new Date(`${date}T00:00:00Z`).getUTCDay()]
    if (!hours || service.closed.includes(date)) continue
    const end = minutesOf(hours[1])
    for (let at = minutesOf(hours[0]); at + service.minutes <= end; at += service.minutes) {
      const start = `${date} ${text(at)}`
      if (start > now) starts.push(start)
    }
  }
  return starts
}

/** All records of a type, page by page. */
export async function all(store, type, options = {}) {
  const found = []
  for (let after = options.after; ; ) {
    const page = await store("records.list", { type, ...options, after })
    found.push(...page)
    if (page.length < 100) return found
    after = page.at(-1).key
  }
}

/** What the checkout field holds: "2026-12-24 09:00 #K7QF2X". */
export const slotValue = (start, code) => `${start} #${code}`
export const readValue = (value) => {
  const found = /^(\d{4}-\d\d-\d\d \d\d:\d\d) #([A-Z0-9]{6})$/.exec(value ?? "")
  return found ? { start: found[1], code: found[2] } : null
}

/** The services among some lines, by SKU. */
export async function servicesIn(store, lines) {
  const services = await all(store, "service")
  return lines.flatMap((line) => {
    const service = services.find(({ data }) => data.skus.includes(line.sku))
    return service ? [{ line, product: service.key, service: service.data }] : []
  })
}
