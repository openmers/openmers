import { Badge } from "@openmers/ui"

export default function Example() {
  return (
    <div className="flex gap-2">
      <Badge>Draft</Badge>
      <Badge color="green">Active</Badge>
      <Badge color="orange" progress="partial">
        Partly shipped
      </Badge>
    </div>
  )
}
