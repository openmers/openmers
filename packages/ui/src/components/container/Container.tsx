import type { ComponentProps } from "react"
import { cn } from "../../utils/cn"

/** A card without fixed parts: the caller lays out what is inside. */
export function Container({ className, ...rest }: ComponentProps<"div">) {
  return (
    <div
      data-slot="card"
      className={cn(
        "squircle w-full rounded-(--radius-card) bg-card p-4 text-sm text-card-foreground shadow-(--elevation-card)",
        className,
      )}
      {...rest}
    />
  )
}
