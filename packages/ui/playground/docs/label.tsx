import { Input, Label } from "@openmers/ui"

export default function Example() {
  return (
    <div className="flex flex-col gap-2">
      <Label htmlFor="sku">SKU</Label>
      <Input id="sku" defaultValue="MUG-BLUE" />
    </div>
  )
}
