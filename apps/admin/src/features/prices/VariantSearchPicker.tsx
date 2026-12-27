import { Text } from "@openmers/ui"
import { RecordSearch } from "../../components/RecordSearch"
import { searchVariants } from "../../lib/recordLookup"
import { m } from "../../paraglide/messages.js"

export type VariantSearchPick = {
  publicId: string
  name: string
  sku: string
}

/** Variant search picker: find by product name or SKU and keep the picked name and SKU visible. */
export function VariantSearchPicker({
  selected,
  onSelect,
}: {
  selected: readonly VariantSearchPick[]
  onSelect: (pick: VariantSearchPick) => void
}) {
  return (
    <div className="flex flex-col gap-2 rounded-lg border p-3">
      <Text size="small" weight="plus">
        {m.add_a_variant()}
      </Text>
      <RecordSearch
        kind="variant"
        search={searchVariants}
        chosen={selected.map((pick) => pick.publicId)}
        size="small"
        placeholder={m.search_variant_by_name_or_sku()}
        aria-label={m.search_variants()}
        empty={m.no_matching_variants()}
        onPick={({ id, title, sku }) => onSelect({ publicId: id, name: title, sku })}
      />
      {selected.map((pick) => (
        <Text key={pick.publicId} size="small">
          {pick.name} · {pick.sku}
        </Text>
      ))}
    </div>
  )
}
