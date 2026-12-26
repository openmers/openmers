import { Input, Label } from "@openmers/shop-ui"

export default function Example() {
  return (
    <div className="flex flex-col gap-2">
      <Label htmlFor="phone">Phone</Label>
      <Input id="phone" type="tel" />
    </div>
  )
}
