import { cva } from "class-variance-authority"

export const dateSegmentVariants = cva(
  "rounded-sm px-px tabular-nums outline-none focus-visible:bg-primary focus-visible:text-primary-foreground",
)

export const dateSegmentPlaceholderVariants = cva("text-placeholder uppercase")

export const dateSegmentLiteralVariants = cva("mx-0.5 text-muted-foreground")
