import { Input, Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@openmers/ui"
import { m } from "../../paraglide/messages.js"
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
    <div className="flex flex-wrap gap-2">
      <Input
        type="search"
        size="small"
        className="w-56"
        aria-label={m.search_variants()}
        placeholder={m.search_variants()}
        value={q}
        onChange={(event) => onSearch(event.target.value)}
      />
      {options.length > 0 ? (
        <Select
          size="small"
          value={group ?? NONE}
          onValueChange={(value) => onGroup(value === NONE ? null : value)}
        >
          <SelectTrigger aria-label={m.group_variants()} className="w-44">
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value={NONE}>{m.not_grouped()}</SelectItem>
            {options.map((option) => (
              <SelectItem key={option.code} value={option.code}>
                {m.group_by({ name: option.name })}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
      ) : null}
    </div>
  )
}
