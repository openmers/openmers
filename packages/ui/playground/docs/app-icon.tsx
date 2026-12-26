import { AppIcon } from "@openmers/ui"
import { Package, Tag, Truck } from "@openmers/ui/icons"

export default function Example() {
  return (
    <div className="flex gap-3">
      <AppIcon icon={Package} color="blue" />
      <AppIcon icon={Tag} color="pink" />
      <AppIcon icon={Truck} color="green" />
    </div>
  )
}
