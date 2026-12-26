import { Input, Label } from "@openmers/ui"

export default function Example() {
  return (
    <div className="flex flex-col gap-2">
      <Label htmlFor="name">Name</Label>
      <Input id="name" placeholder="Blue mug" />
    </div>
  )
}
