import { Input, Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@openmers/ui"
import type { ProductDetail } from "./productFormState"

const NONE = "__none__"

/** Search and grouping of a long variant list. */
export function VariantsToolbar({
  options,
  q,
  group,
  onSearch,
  onGroup,
}: {
  options: ProductDetail["options"]
  q: string
  group: string | null
  onSearch: (q: string) => void
  onGroup: (option: string | null) => void
}) {
  return (
    <div className="flex flex-wrap gap-2 px-6">
      <Input
        type="search"
        size="small"
        className="w-56"
        aria-label="Search variants"
        placeholder="Search variants"
        value={q}
        onChange={(event) => onSearch(event.target.value)}
      />
      {options.length > 0 ? (
        <Select
          size="small"
          value={group ?? NONE}
          onValueChange={(value) => onGroup(value === NONE ? null : value)}
        >
          <SelectTrigger aria-label="Group variants" className="w-44">
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value={NONE}>Not grouped</SelectItem>
            {options.map((option) => (
              <SelectItem key={option.code} value={option.code}>
                Group by {option.name}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
      ) : null}
    </div>
  )
}
