import { X } from "lucide-react"
import type { ReactNode } from "react"
import { cn } from "../../utils/cn"
import { IconButton } from "../icon-button"

/** One condition of a rule on a soft ground: what is looked at, how it is compared, with what. */
export function ConditionRow({
  label,
  removeLabel,
  onRemove,
  className,
  children,
}: {
  /** Names the group for screen readers. */
  label: string
  removeLabel: string
  /** Missing when the condition cannot go. */
  onRemove?: () => void
  className?: string
  children: ReactNode
}) {
  return (
    // biome-ignore lint/a11y/useSemanticElements: a fieldset cannot be laid out as a wrapping row everywhere
    <div
      role="group"
      aria-label={label}
      className={cn(
        "squircle flex w-full items-start gap-2 rounded-(--radius-popover) bg-muted p-2",
        className,
      )}
    >
      <div className="flex min-w-0 flex-1 flex-wrap items-center gap-2">{children}</div>
      {onRemove ? (
        <IconButton
          type="button"
          size="small"
          variant="transparent"
          className="shrink-0"
          aria-label={removeLabel}
          title={removeLabel}
          onClick={onRemove}
        >
          <X aria-hidden />
        </IconButton>
      ) : null}
    </div>
  )
}
