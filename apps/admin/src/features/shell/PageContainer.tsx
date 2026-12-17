import { cn } from "@openmers/ui"
import type { ComponentProps } from "react"

/** Shared stacked card spacing used by centered page areas. */
export const pageStackClass = "flex flex-col gap-4"

/** Centered content column for Settings, create/edit and detail pages (same width as Settings). */
export function PageContainer({ className, ...rest }: ComponentProps<"div">) {
  return <div className={cn("mx-auto w-full max-w-3xl", pageStackClass, className)} {...rest} />
}
