import type { ComponentProps } from "react"
import { cn } from "../../utils/cn"

/** One terminal command on the dark chrome, usually with a `Copy` button after it. */
export function Command({ className, ...rest }: ComponentProps<"div">) {
  return (
    <div
      className={cn(
        "squircle flex items-center rounded-(--radius-control) bg-chrome px-4 py-2 text-chrome-muted [&>code]:mx-2 [&>code]:text-chrome-foreground",
        className,
      )}
      {...rest}
    />
  )
}
