import { cva, type VariantProps } from "class-variance-authority"

export const hintVariants = cva("text-xs", {
  variants: {
    variant: {
      info: "text-muted-foreground",
      error: "text-critical-icon",
    },
  },
  defaultVariants: {
    variant: "info",
  },
})

export type HintVariants = VariantProps<typeof hintVariants>
