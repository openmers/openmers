import { IconButton } from "@openmers/ui"
import { Trash2 } from "@openmers/ui/icons"
import { m } from "../paraglide/messages.js"

/** Takes one chosen row out of a list. */
export function RemoveButton({
  name,
  disabled,
  onClick,
}: {
  name: string
  disabled?: boolean
  onClick: () => void
}) {
  return (
    <IconButton
      type="button"
      size="small"
      variant="transparent"
      className="shrink-0 text-destructive hover:text-destructive"
      aria-label={m.remove({ name })}
      title={m.remove_2()}
      disabled={disabled}
      onClick={onClick}
    >
      <Trash2 aria-hidden="true" />
    </IconButton>
  )
}
