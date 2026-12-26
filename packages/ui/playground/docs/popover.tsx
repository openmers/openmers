import { Button, Checkbox, Label, Popover, PopoverContent, PopoverTrigger } from "@openmers/ui"

export default function Example() {
  return (
    <Popover defaultOpen>
      <PopoverTrigger asChild>
        <Button variant="secondary">Filter</Button>
      </PopoverTrigger>
      <PopoverContent>
        <div className="flex items-center gap-2">
          <Checkbox id="open" defaultChecked />
          <Label htmlFor="open">Open orders only</Label>
        </div>
      </PopoverContent>
    </Popover>
  )
}
