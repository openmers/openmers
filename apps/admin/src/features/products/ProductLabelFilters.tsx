import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@openmers/ui"
import { useQuery } from "@tanstack/react-query"
import { rpc } from "../../lib/api"
import { m } from "../../paraglide/messages.js"

export type ProductLabels = { vendor?: string; productType?: string; tag?: string }

// Leading space: labels are trimmed, so no real one can equal it.
const ALL = " all"
const FILTERS = [
  { key: "vendor", list: "vendors", label: m.vendor_filter(), all: m.all_vendors() },
  { key: "productType", list: "types", label: m.type_filter(), all: m.all_types() },
  { key: "tag", list: "tags", label: m.tag_filter(), all: m.all_tags() },
] as const

/** Vendor, type and tag filters; each shows once the shop uses such labels. */
export function ProductLabelFilters({
  value,
  onChange,
}: {
  value: ProductLabels
  onChange: (value: ProductLabels) => void
}) {
  const { data } = useQuery(rpc.admin.products.labels.queryOptions())
  return FILTERS.map(({ key, list, label, all }) => {
    const chosen = value[key]
    const used = data?.[list] ?? []
    // a saved view can name a label that is no longer in use
    const options = chosen && !used.includes(chosen) ? [chosen, ...used] : used
    if (options.length === 0) return null
    return (
      <Select
        key={key}
        size="small"
        value={chosen ?? ALL}
        onValueChange={(next) => onChange({ ...value, [key]: next === ALL ? undefined : next })}
      >
        <SelectTrigger aria-label={label} className="w-36">
          <SelectValue />
        </SelectTrigger>
        <SelectContent>
          <SelectItem value={ALL}>{all}</SelectItem>
          {options.map((option) => (
            <SelectItem key={option} value={option}>
              {option}
            </SelectItem>
          ))}
        </SelectContent>
      </Select>
    )
  })
}
