import { m } from "../paraglide/messages.js"
import { getLocale } from "../paraglide/runtime.js"

// Admin keeps a fixed en-US output for now; the implementation lives in @openmers/ui.
export { formatDate, formatMoney } from "@openmers/ui"

const percents = new Intl.NumberFormat(getLocale(), {
  style: "percent",
  minimumFractionDigits: 1,
  maximumFractionDigits: 1,
})

/** `12.34` as "12.3%", written the way the reader's language does. */
export const formatPercent = (value: number) => percents.format(value / 100)

/** Human file size in binary steps: bytes below 1 KB, then KB, then MB. */
export function formatBytes(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`
  if (bytes < 1024 * 1024) return m.kb({ bytes: (bytes / 1024).toFixed(1) })
  return m.mb({ bytes: (bytes / (1024 * 1024)).toFixed(1) })
}
