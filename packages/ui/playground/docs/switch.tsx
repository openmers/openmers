import { Label, Switch } from "@openmers/ui"

export default function Example() {
  return (
    <div className="flex items-center gap-2">
      <Switch id="live" defaultChecked />
      <Label htmlFor="live">Show in the shop</Label>
    </div>
  )
}
