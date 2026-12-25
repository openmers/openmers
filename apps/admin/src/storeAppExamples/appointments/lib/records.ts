import type { AppRecord, AppStore } from "@openmers/app"

/** A product sold with a time; its key is the product. */
export type Service = {
  name: string
  skus: string[]
  minutes: number
  /** Day of the week, 0 for Sunday, to when the shop opens and closes. */
  hours: Record<string, [string, string]>
  /** Dates without appointments. */
  closed: string[]
}

export type Booking = {
  start: string
  service: string
  minutes: number
  order: string
  number: string
  name: string | null
  phone: string | null
  /** Someone else has the same time. */
  clash: boolean
}

/** A time someone holds, and after the order the appointment. Its key is the product and the time. */
export type Slot = { code: string } & Partial<Booking>

export const isBooked = (slot: Slot): slot is { code: string } & Booking => slot.order !== undefined

/** All records of a type, page by page. */
export async function all<Data>(
  store: AppStore,
  type: "service" | "slot",
  options: { prefix?: string; after?: string } = {},
): Promise<AppRecord<Data>[]> {
  const found: AppRecord<Data>[] = []
  for (let { after } = options; ; after = found.at(-1)?.key) {
    const page = await store<Data>("records.list", { type, ...options, after })
    found.push(...page)
    if (page.length < 100) return found
  }
}

/** The services among some lines, by SKU. */
export async function servicesIn<Line extends { sku: string | null }>(
  store: AppStore,
  lines: Line[],
) {
  const services = await all<Service>(store, "service")
  return lines.flatMap((line) => {
    const service = services.find(({ data }) => line.sku !== null && data.skus.includes(line.sku))
    return service ? [{ line, product: service.key, service: service.data }] : []
  })
}
