import { IconButton } from "@openmers/ui"
import { Plus, X } from "@openmers/ui/icons"

export default function Example() {
  return (
    <div className="flex gap-2">
      <IconButton aria-label="Add">
        <Plus />
      </IconButton>
      <IconButton aria-label="Remove" variant="transparent">
        <X />
      </IconButton>
    </div>
  )
}
