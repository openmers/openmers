import { NumberInput } from "@openmers/ui"

export default function Example() {
  return (
    <NumberInput type="number" defaultValue={6} min={1} max={12} aria-label="Pieces" suffix="pcs" />
  )
}
