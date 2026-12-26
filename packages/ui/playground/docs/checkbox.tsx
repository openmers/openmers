import { Checkbox, Label } from "@openmers/ui"

export default function Example() {
  return (
    <div className="flex items-center gap-2">
      <Checkbox id="terms" defaultChecked />
      <Label htmlFor="terms">Send the customer an e-mail</Label>
    </div>
  )
}
