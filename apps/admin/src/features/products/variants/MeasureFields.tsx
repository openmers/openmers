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
import { m } from "../../../paraglide/messages.js"
import type { VariantFormValues } from "../variantFormState"

export const UNIT_NAMES: Partial<Record<MeasureUnit, string>> = { m2: "m²", item: "items" }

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

/** What one piece contains and the amount its unit price is for. */
export function MeasureFields({
  values,
  error,
  change,
}: {
  values: VariantFormValues
  error?: string
  change: (patch: Partial<VariantFormValues>) => void
}) {
  const { measure } = values
  const setMeasure = (patch: Partial<typeof measure>) =>
    change({ measure: { ...measure, ...patch } })
  return (
    <fieldset className="flex flex-col gap-1">
      <Label htmlFor="variant-measure">{m.unit_price_one_item_contains()}</Label>
      <div className="flex flex-wrap items-center gap-2">
        <Input
          id="variant-measure"
          inputMode="decimal"
          className="w-28"
          value={measure.quantity}
          onChange={(event) => setMeasure({ quantity: event.target.value })}
        />
        <UnitSelect
          label={m.unit_of_the_contents()}
          value={measure.unit}
          units={MEASURE_UNITS}
          onChange={(unit) =>
            setMeasure({
              unit,
              perUnit: sameMeasure(unit, measure.perUnit) ? measure.perUnit : unit,
            })
          }
        />
        <Label htmlFor="variant-measure-per">{m.priced_per()}</Label>
        <Input
          id="variant-measure-per"
          type="number"
          min={1}
          className="w-28"
          value={measure.perQuantity}
          onChange={(event) => setMeasure({ perQuantity: event.target.value })}
        />
        <UnitSelect
          label={m.unit_of_the_price()}
          value={measure.perUnit}
          units={MEASURE_UNITS.filter((unit) => sameMeasure(unit, measure.unit))}
          onChange={(perUnit) => setMeasure({ perUnit })}
        />
      </div>
      {error ? (
        <Hint variant="error">{error}</Hint>
      ) : (
        <Hint>{m.for_goods_sold_by_weight_or_volume_e()}</Hint>
      )}
    </fieldset>
  )
}
