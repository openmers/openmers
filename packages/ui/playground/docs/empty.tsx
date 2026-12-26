import { Button, Empty } from "@openmers/ui"
import { Package } from "@openmers/ui/icons"

export default function Example() {
  return (
    <Empty
      icon={Package}
      title="No orders to pack"
      description="New orders appear here by themselves."
    >
      <Button variant="secondary">Read how it works</Button>
    </Empty>
  )
}
