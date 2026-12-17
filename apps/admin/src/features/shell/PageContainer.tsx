import { cn } from "@openmers/ui"
import type { ComponentProps } from "react"

/** Centered content column for Settings, create/edit and detail pages (same width as Settings). */
export function PageContainer({ className, ...rest }: ComponentProps<"div">) {
  return <div className={cn("mx-auto flex w-full max-w-3xl flex-col gap-4", className)} {...rest} />
}
