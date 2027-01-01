import { cn } from "@openmers/ui"
import type { ComponentProps } from "react"

/** Shared stacked card spacing used by centered page areas. */
export const pageStackClass = "flex flex-col gap-4"

type Props = ComponentProps<"div"> & {
  /** Room for an editor with a list beside it; the column around it widens too. */
  wide?: boolean
}

/** Centered content column for Settings, create/edit and detail pages (same width as Settings). */
export function PageContainer({ className, wide, ...rest }: Props) {
  const width = wide ? "max-w-5xl" : "max-w-3xl has-data-wide:max-w-5xl has-data-columns:max-w-6xl"
  return (
    <div
      data-wide={wide || undefined}
      className={cn("mx-auto w-full", width, pageStackClass, className)}
      {...rest}
    />
  )
}
