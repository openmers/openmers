import { Badge } from "@openmers/shop-ui"

export default function Example() {
  return (
    <div className="flex gap-2">
      <Badge>New</Badge>
      <Badge variant="secondary">Handmade</Badge>
      <Badge variant="outline">Last pieces</Badge>
    </div>
  )
}
