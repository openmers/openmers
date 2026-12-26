import { Badge, Tooltip } from "@openmers/ui"

export default function Example() {
  return (
    <Tooltip content="Sold in the last 30 days" defaultOpen>
      <Badge color="blue">128</Badge>
    </Tooltip>
  )
}
