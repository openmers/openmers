import { MEASURE_UNITS, type MeasureUnit, sameMeasure } from "@openmers/contract/unitMeasure"
import {
  Hint,
  Input,
  Label,
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@openmers/ui"
import { RecordListField } from "../../components/RecordListField"
import { MoneyField } from "../../components/ScaledInput"
import { useChannelCurrency } from "../../lib/useChannelCurrency"
import type { VariantErrors, VariantFormValues } from "./variantFormState"

const UNIT_NAMES: Partial<Record<MeasureUnit, string>> = { m2: "m²", item: "items" }

function UnitSelect({
  label,
  value,
  units,
  onChange,
}: {
  label: string
  value: MeasureUnit
  units: readonly MeasureUnit[]
  onChange: (unit: MeasureUnit) => void
}) {
  return (
    <Select value={value} onValueChange={(next) => onChange(next as MeasureUnit)}>
      <SelectTrigger aria-label={label} className="w-24">
        <SelectValue />
      </SelectTrigger>
      <SelectContent>
        {units.map((unit) => (
          <SelectItem key={unit} value={unit}>
            {UNIT_NAMES[unit] ?? unit}
          </SelectItem>
        ))}
      </SelectContent>
    </Select>
  )
}

/** Cost, unit price and customs details of a variant. */
export function VariantGoodsFields({
  values,
  errors,
  change,
}: {
  values: VariantFormValues
  errors: VariantErrors
  change: (patch: Partial<VariantFormValues>) => void
}) {
  const channelCurrency = useChannelCurrency()
  const { measure } = values
  const foreign =
    !values.costTouched && values.costCurrency !== "" && values.costCurrency !== channelCurrency
  const setMeasure = (patch: Partial<typeof measure>) =>
    change({ measure: { ...measure, ...patch } })
  const error = (text?: string) => (text ? <Hint variant="error">{text}</Hint> : null)

  return (
    <div className="grid grid-cols-2 gap-3">
      <div className="flex flex-col gap-1">
        <MoneyField
          id="variant-cost"
          label="Cost per item"
          currency={foreign ? values.costCurrency : channelCurrency}
          value={values.cost}
          disabled={foreign}
          onChange={(cost) => change({ cost, costTouched: true })}
        />
        {error(errors.cost) ?? (
          <Hint>
            {foreign ? "Entered in another channel; change it there." : "Shoppers do not see this."}
          </Hint>
        )}
      </div>
      <div className="flex flex-col gap-1">
        <Label htmlFor="variant-hs">Customs (HS) code</Label>
        <Input
          id="variant-hs"
          maxLength={20}
          value={values.hsCode}
          onChange={(event) => change({ hsCode: event.target.value })}
        />
        {error(errors.hsCode)}
      </div>
      <RecordListField
        id="variant-origin"
        label="Country of origin"
        type="country"
        single
        value={values.originCountry}
        disabled={false}
        onChange={(originCountry) => change({ originCountry })}
      />
      <fieldset className="col-span-2 flex flex-col gap-1">
        <Label htmlFor="variant-measure">Unit price: one item contains</Label>
        <div className="flex flex-wrap items-center gap-2">
          <Input
            id="variant-measure"
            inputMode="decimal"
            className="w-24"
            value={measure.quantity}
            onChange={(event) => setMeasure({ quantity: event.target.value })}
          />
          <UnitSelect
            label="Unit of the contents"
            value={measure.unit}
            units={MEASURE_UNITS}
            onChange={(unit) =>
              setMeasure({
                unit,
                perUnit: sameMeasure(unit, measure.perUnit) ? measure.perUnit : unit,
              })
            }
          />
          <Label htmlFor="variant-measure-per">priced per</Label>
          <Input
            id="variant-measure-per"
            type="number"
            min={1}
            className="w-20"
            value={measure.perQuantity}
            onChange={(event) => setMeasure({ perQuantity: event.target.value })}
          />
          <UnitSelect
            label="Unit of the price"
            value={measure.perUnit}
            units={MEASURE_UNITS.filter((unit) => sameMeasure(unit, measure.unit))}
            onChange={(perUnit) => setMeasure({ perUnit })}
          />
        </div>
        {error(errors.measure) ?? (
          <Hint>
            For goods sold by weight or volume, e.g. 750 ml priced per 1 l. Empty shows none.
          </Hint>
        )}
      </fieldset>
    </div>
  )
}
