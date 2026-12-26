import { Button } from "@openmers/shop-ui"

export default function Example() {
  return (
    <div className="flex gap-2">
      <Button>Add to cart</Button>
      <Button variant="outline">Compare</Button>
      <Button variant="ghost">Later</Button>
    </div>
  )
}
