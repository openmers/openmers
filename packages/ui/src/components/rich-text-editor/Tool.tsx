import type { ComponentProps } from "react"
import { Button } from "../../ui/button"
import { cn } from "../../utils/cn"

/** One icon in the editor's toolbar. */
export function Tool({
  label,
  active,
  className,
  ...rest
}: ComponentProps<typeof Button> & { label: string; active?: boolean }) {
  return (
    <Button
      type="button"
      variant="ghost"
      size="icon-sm"
      aria-label={label}
      title={label}
      aria-pressed={active}
      // Keep the selection in the text while the button is pressed.
      onMouseDown={(event) => event.preventDefault()}
      className={cn("text-muted-foreground aria-pressed:text-foreground", className)}
      {...rest}
    />
  )
}

export function ToolDivider() {
  return <span aria-hidden="true" className="mx-1.5 h-4 w-px shrink-0 bg-divider" />
}
