import { Input, Text } from "@openmers/ui"
import { RecordSearch } from "../../components/RecordSearch"
import { RemoveButton } from "../../components/RemoveButton"
import { searchVariants } from "../../lib/recordLookup"
import { m } from "../../paraglide/messages.js"
import type { AmendmentAddition } from "./amendment"

/**
 * Variant search for the order panels. It searches every variant sold in the channel by SKU or
 * product name and turns a pick into an `add` edit the shared preview/confirm flow validates.
 */
export function AddLinePicker({
  additions,
  disabled,
  onChange,
}: {
  additions: readonly AmendmentAddition[]
  disabled: boolean
  onChange: (next: AmendmentAddition[]) => void
}) {
  const setQuantity = (variantId: string, value: number) => {
    onChange(
      additions.map((addition) =>
        addition.variantId === variantId ? { ...addition, quantity: value } : addition,
      ),
    )
  }
  const remove = (variantId: string) => {
    onChange(additions.filter((addition) => addition.variantId !== variantId))
  }

  return (
    <div className="flex flex-col gap-2 rounded-lg border p-3">
      <Text size="small" weight="plus">
        {m.add_a_line()}
      </Text>
      <RecordSearch
        kind="variant"
        search={searchVariants}
        chosen={additions.map((addition) => addition.variantId)}
        size="small"
        placeholder={m.search_variant_by_sku_or_product()}
        aria-label={m.search_variants()}
        disabled={disabled}
        empty={m.no_matching_variants()}
        onPick={({ id, title, sku }) =>
          onChange([...additions, { variantId: id, name: title, sku, quantity: 1 }])
        }
      />
      {additions.map((addition) => (
        <div key={addition.variantId} className="flex flex-wrap items-center justify-between gap-2">
          <Text size="small">
            {addition.name} · {addition.sku ?? "-"}
          </Text>
          <div className="flex items-center gap-2">
            <Input
              type="number"
              min={1}
              max={1_000_000}
              className="w-28"
              aria-label={m.add_quantity_for({ name: addition.name })}
              disabled={disabled}
              value={addition.quantity}
              onChange={(event) => setQuantity(addition.variantId, Number(event.target.value))}
            />
            <RemoveButton
              name={addition.name}
              disabled={disabled}
              onClick={() => remove(addition.variantId)}
            />
          </div>
        </div>
      ))}
    </div>
  )
}
