import { Label, RadioGroup, RadioGroupItem } from "@openmers/shop-ui"

export default function Example() {
  return (
    <RadioGroup defaultValue="short" aria-label="Length">
      <div className="flex items-center gap-2">
        <RadioGroupItem id="short" value="short" />
        <Label htmlFor="short">30 minutes</Label>
      </div>
      <div className="flex items-center gap-2">
        <RadioGroupItem id="long" value="long" />
        <Label htmlFor="long">60 minutes</Label>
      </div>
    </RadioGroup>
  )
}
