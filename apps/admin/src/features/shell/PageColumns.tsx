import { cn } from "@openmers/ui"
import type { ReactNode } from "react"
import { pageStackClass } from "./PageContainer"

/** Two-column detail layout: wide main column left, narrow sticky-friendly aside right. */
export function PageColumns({
  main,
  aside,
  className,
}: {
  main: ReactNode
  aside?: ReactNode
  className?: string
}) {
  return (
    <div
      className={cn("mx-auto grid w-full max-w-5xl items-start gap-4 lg:grid-cols-3", className)}
    >
      <div className={cn("min-w-0 lg:col-span-2", pageStackClass)}>{main}</div>
      {aside ? (
        <div className={cn("min-w-0 lg:sticky lg:top-4", pageStackClass)}>{aside}</div>
      ) : null}
    </div>
  )
}
