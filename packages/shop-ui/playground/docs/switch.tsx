import { Label, Switch } from "@openmers/shop-ui"

export default function Example() {
  return (
    <div className="flex items-center gap-2">
      <Switch id="remind" defaultChecked />
      <Label htmlFor="remind">Remind me one day before</Label>
    </div>
  )
}
