import { Hint, Label, UnitInput } from "@openmers/ui"
import { useState } from "react"
import { fromUnit, toUnit, useUnit } from "../../../lib/units"
import { m } from "../../../paraglide/messages.js"
import type { VariantErrors, VariantFormValues } from "../variantFormState"

type Field = "weight" | "length" | "width" | "height"
/** The first letters only stand before the numbers; the full names are read out. */
const SIDES = [
  ["length", m.length(), m.length_mark()],
  ["width", m.width(), m.width_mark()],
  ["height", m.height(), m.height_mark()],
] as const

/** What one piece weighs and the box it goes in, each in one field with a unit of its own. */
export function ParcelFields({
  values,
  errors,
  disabled,
  change,
}: {
  values: VariantFormValues
  errors: VariantErrors
  disabled: boolean
  change: (patch: Partial<VariantFormValues>) => void
}) {
  const weight = useUnit("weight")
  const side = useUnit("side")
  // as it was typed, while it still stands for the value: "1." would turn into "1" otherwise
  const [typed, setTyped] = useState<{ name: Field; text: string; unit: string } | null>(null)
  const part = (name: Field, label: string, { name: unit, unit: size }: typeof weight) => ({
    id: `variant-${name}`,
    label,
    value:
      typed?.name === name && typed.unit === unit && fromUnit(typed.text, size) === values[name]
        ? typed.text
        : toUnit(values[name], size),
    invalid: Boolean(errors[name]),
    onChange: (text: string) => {
      setTyped({ name, text, unit })
      change({ [name]: fromUnit(text, size) })
    },
  })
  const problem = (...names: Field[]) => {
    const found = names.map((name) => errors[name]).find(Boolean)
    return found ? (
      <Hint variant="error" role="alert">
        {found}
      </Hint>
    ) : null
  }
  return (
    <div className="@container">
      <div className="grid gap-3 @md:grid-cols-5">
        <div className="flex min-w-0 flex-col gap-1 @md:col-span-2">
          <Label htmlFor="variant-weight">{m.weight()}</Label>
          <UnitInput
            parts={[part("weight", m.weight(), weight)]}
            unit={weight.name}
            units={weight.options}
            unitLabel={m.unit({ label: m.weight() })}
            disabled={disabled}
            onUnitChange={weight.choose}
          />
          {problem("weight")}
        </div>
        <div className="flex min-w-0 flex-col gap-1 @md:col-span-3">
          <Label htmlFor="variant-length">{m.packed_size()}</Label>
          <UnitInput
            parts={SIDES.map(([name, label, mark]) => ({ ...part(name, label, side), mark }))}
            unit={side.name}
            units={side.options}
            unitLabel={m.unit({ label: m.packed_size() })}
            disabled={disabled}
            onUnitChange={side.choose}
          />
          {problem("length", "width", "height")}
        </div>
      </div>
    </div>
  )
}
