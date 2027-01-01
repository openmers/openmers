import { UnitInput } from "@openmers/ui"
import { useState } from "react"

const UNITS = ["cm", "in"].map((unit) => ({ value: unit, label: unit }))

export default function Example() {
  const [unit, setUnit] = useState("cm")
  const [sides, setSides] = useState({ Length: "30", Width: "20", Height: "10" })
  return (
    <UnitInput
      unit={unit}
      units={UNITS}
      unitLabel="Unit of the sides"
      onUnitChange={setUnit}
      parts={Object.entries(sides).map(([label, value]) => ({
        id: label,
        label,
        mark: label[0],
        value,
        onChange: (next) => setSides({ ...sides, [label]: next }),
      }))}
    />
  )
}
