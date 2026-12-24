import type { ComponentProps } from "react"
import { cn } from "../../utils/cn"
import { Badge } from "../badge"

type Props = ComponentProps<typeof Badge> & { size?: "base" | "large" }

export function IconBadge({ size = "base", className, ...rest }: Props) {
  return (
    <Badge
      className={cn("px-0 [&>svg]:size-4!", size === "large" ? "size-7" : "size-6", className)}
      {...rest}
    />
  )
}
