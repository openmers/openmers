import { Hint, QuickField, SelectChip, SelectItem } from "@openmers/ui"
import { MoneyField } from "../../../components/ScaledInput"
import { useChannelCurrency } from "../../../lib/useChannelCurrency"
import { m } from "../../../paraglide/messages.js"
import { currencySymbol, toMajorUnits } from "../../prices/money"
import type { TaxCategory, VariantErrors, VariantFormValues } from "../variantFormState"
import { MeasureFields, UNIT_NAMES } from "./MeasureFields"
import { Chips } from "./Section"

/** What goes with the price of a variant: its cost, its price per unit and its tax. */
export function PriceChips({
  values,
  errors,
  taxCategories,
  disabled,
  change,
}: {
  values: VariantFormValues
  errors: VariantErrors
  taxCategories: TaxCategory[]
  disabled: boolean
  change: (patch: Partial<VariantFormValues>) => void
}) {
  const channelCurrency = useChannelCurrency()
  const costCurrency = values.costCurrency || channelCurrency
  const foreignCost =
    !values.costTouched && values.costCurrency !== "" && values.costCurrency !== channelCurrency
  const { measure } = values
  return (
    <Chips>
      <QuickField
        label={m.cost_per_item()}
        value={
          values.cost && costCurrency && /^\d+$/.test(values.cost)
            ? `${currencySymbol(costCurrency)}${toMajorUnits(Number(values.cost), costCurrency)}`
            : values.cost
        }
        invalid={Boolean(errors.cost)}
        disabled={disabled}
      >
        <MoneyField
          id="variant-cost"
          label={m.cost_per_item()}
          currency={foreignCost ? values.costCurrency : channelCurrency}
          value={values.cost}
          disabled={foreignCost}
          onChange={(cost) => change({ cost, costTouched: true })}
        />
        <Hint variant={errors.cost ? "error" : undefined}>
          {errors.cost ??
            (foreignCost
              ? m.entered_in_another_channel_change_it_there()
              : m.shoppers_do_not_see_this())}
        </Hint>
      </QuickField>
      <QuickField
        label={m.unit_price()}
        value={
          measure.quantity ? `${measure.quantity} ${UNIT_NAMES[measure.unit] ?? measure.unit}` : ""
        }
        invalid={Boolean(errors.measure)}
        disabled={disabled}
      >
        <MeasureFields values={values} error={errors.measure} change={change} />
      </QuickField>
      <SelectChip
        label={m.tax_category()}
        value={values.taxCategoryCode}
        invalid={Boolean(errors.taxCategoryCode)}
        disabled={disabled}
        onValueChange={(taxCategoryCode) => change({ taxCategoryCode })}
      >
        {taxCategories.map((category) => (
          <SelectItem key={category.code} value={category.code}>
            {category.name}
          </SelectItem>
        ))}
      </SelectChip>
    </Chips>
  )
}
