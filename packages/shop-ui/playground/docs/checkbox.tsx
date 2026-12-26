import { Checkbox, Label } from "@openmers/shop-ui"

export default function Example() {
  return (
    <div className="flex items-center gap-2">
      <Checkbox id="gift" defaultChecked />
      <Label htmlFor="gift">Wrap it as a gift</Label>
    </div>
  )
}
