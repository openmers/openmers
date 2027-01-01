import { CurrencyInput, NumberInput, Text } from "@openmers/ui"
import { m } from "../../paraglide/messages.js"
import { currencySymbol } from "../prices/money"
import type { ProductDetail } from "./productFormState"
import type { useVariantCells } from "./useVariantCells"

type Cells = ReturnType<typeof useVariantCells>
type Variant = ProductDetail["variants"][number]

export function PriceInput({
  label,
  list,
  value,
  placeholder,
  disabled,
  plain,
  onChange,
}: {
  label: string
  list: Cells["lists"][number]
  value: string
  placeholder?: string
  disabled: boolean
  /** In a table: narrow, without the plus and minus buttons. */
  plain?: boolean
  onChange: (value: string) => void
}) {
  return (
    <CurrencyInput
      size="small"
      plain={plain}
      className={plain ? "w-32 min-w-32" : undefined}
      symbol={currencySymbol(list.currency)}
      code={list.currency}
      aria-label={label}
      placeholder={placeholder}
      disabled={disabled}
      value={value}
      onChange={(event) => onChange(event.target.value)}
    />
  )
}

export function StockInput({
  cells,
  variant,
  location,
  plain,
}: {
  cells: Cells
  variant: Variant
  location: Cells["locations"][number]
  plain?: boolean
}) {
  if (!variant.trackInventory) {
    return (
      <Text size="small" className="text-muted-foreground">
        {m.not_tracked()}
      </Text>
    )
  }
  return (
    <NumberInput
      type="number"
      size={plain ? "small" : undefined}
      plain={plain}
      className={plain ? "w-20 min-w-20" : undefined}
      inputClassName={plain ? "text-end" : undefined}
      min={0}
      step={1}
      aria-label={m.stock_of_at({ sku: variant.sku, name: location.name })}
      disabled={!cells.canStock || !cells.loaded}
      value={cells.stock(variant.publicId, location.publicId)}
      onChange={(event) => cells.type([variant.publicId], location.publicId, event.target.value)}
    />
  )
}
