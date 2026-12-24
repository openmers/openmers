import { Input, Label } from "@openmers/ui"
import { ChoiceField } from "../../components/ChoiceField"
import { RecordListField } from "../../components/RecordListField"
import { MoneyField } from "../../components/ScaledInput"
import { useChannelCurrency } from "../../lib/useChannelCurrency"
import { m } from "../../paraglide/messages.js"
import type { BulkValues } from "./variantBulk"
import type { TaxCategory } from "./variantFormState"

const KEEP = "keep"
const YES_NO = [
  { value: KEEP, label: m.leave_as_it_is() },
  { value: "yes", label: m.yes() },
  { value: "no", label: m.no() },
]

/** The fields several variants can share. */
export function VariantBulkFields({
  values,
  currency,
  taxCategories,
  change,
}: {
  values: BulkValues
  /** Of the base price list; without one there are no price fields. */
  currency?: string
  taxCategories: TaxCategory[]
  change: (patch: Partial<BulkValues>) => void
}) {
  const channelCurrency = useChannelCurrency()
  const text = (name: "price" | "before" | "weight" | "hsCode", label: string) => (
    <div className="flex flex-col gap-1">
      <Label htmlFor={`bulk-${name}`}>{label}</Label>
      <Input
        id={`bulk-${name}`}
        inputMode={name === "hsCode" ? undefined : "decimal"}
        value={values[name]}
        onChange={(event) => change({ [name]: event.target.value })}
      />
    </div>
  )
  const choice = (
    name: "trackInventory" | "allowBackorder" | "taxCategoryCode",
    label: string,
    options: { value: string; label: string }[],
  ) => (
    <ChoiceField
      id={`bulk-${name}`}
      label={label}
      value={values[name] || KEEP}
      options={options}
      disabled={false}
      onChange={(value) => change({ [name]: value === KEEP ? "" : value })}
    />
  )

  return (
    <div className="grid gap-3 sm:grid-cols-2">
      {currency ? text("price", m.price_2({ currency })) : null}
      {currency ? text("before", m.price_before_discount({ currency })) : null}
      <div className="flex flex-col gap-1">
        <MoneyField
          id="bulk-cost"
          label={m.cost_per_item()}
          currency={channelCurrency}
          value={values.cost}
          onChange={(cost) => change({ cost })}
        />
      </div>
      {text("weight", m.weight_g())}
      {choice("taxCategoryCode", m.tax_category(), [
        { value: KEEP, label: m.leave_as_it_is() },
        ...taxCategories.map(({ code, name }) => ({ value: code, label: name })),
      ])}
      {choice("trackInventory", m.track_inventory(), YES_NO)}
      {choice("allowBackorder", m.sell_when_out_of_stock(), YES_NO)}
      {text("hsCode", m.customs_hs_code())}
      <RecordListField
        id="bulk-origin"
        label={m.country_of_origin()}
        type="country"
        single
        value={values.originCountry}
        disabled={false}
        onChange={(originCountry) => change({ originCountry })}
      />
    </div>
  )
}
