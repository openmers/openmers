import { IconBadge } from "@openmers/ui"
import { Bell, Check } from "@openmers/ui/icons"

export default function Example() {
  return (
    <div className="flex gap-2">
      <IconBadge color="green">
        <Check />
      </IconBadge>
      <IconBadge color="orange" size="large">
        <Bell />
      </IconBadge>
    </div>
  )
}
