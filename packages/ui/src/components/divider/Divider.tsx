import type { ComponentProps } from "react"
import { cn } from "../../utils/cn"

type Props = Omit<ComponentProps<"div">, "children"> & {
  orientation?: "horizontal" | "vertical"
  variant?: "dashed" | "solid"
}

export function Divider({
  orientation = "horizontal",
  variant = "solid",
  className,
  ...rest
}: Props) {
  return (
    // biome-ignore lint/a11y/useSemanticElements: <hr> cannot be vertical; one element serves both orientations
    <div
      aria-orientation={orientation}
      role="separator"
      className={cn(
        orientation === "horizontal" ? "w-full border-t" : "h-full border-s",
        variant === "dashed" ? "border-dashed border-border" : "border-divider",
        className,
      )}
      {...rest}
    />
  )
}
