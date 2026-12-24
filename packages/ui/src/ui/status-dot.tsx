import { cva, type VariantProps } from "class-variance-authority"
import type * as React from "react"
import { cn } from "../utils/cn"

const statusDotVariants = cva("relative size-2 shrink-0 rounded-full bg-current", {
  variants: {
    tone: {
      neutral: "text-muted-foreground",
      info: "text-info-icon",
      success: "text-success-icon",
      caution: "text-caution-icon",
      warning: "text-warning-icon",
      critical: "text-critical-icon",
      magic: "text-magic-icon",
    },
  },
  defaultVariants: { tone: "neutral" },
})

/** A coloured dot and its label. The label carries the meaning. */
function StatusDot({
  className,
  tone,
  live = false,
  children,
  ...props
}: React.ComponentProps<"span"> &
  VariantProps<typeof statusDotVariants> & {
    /** Ripples, for something updating right now. */
    live?: boolean
  }) {
  return (
    <span
      data-slot="status-dot"
      className={cn("inline-flex min-h-5 items-center gap-2 text-sm", className)}
      {...props}
    >
      <span aria-hidden className={statusDotVariants({ tone })}>
        {live && (
          <span className="absolute inset-0 animate-ping rounded-full bg-current opacity-60 [animation-duration:1.8s] motion-reduce:hidden" />
        )}
      </span>
      {children}
    </span>
  )
}

export { StatusDot }
