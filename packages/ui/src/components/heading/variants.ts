import { cva, type VariantProps } from "class-variance-authority"

export const headingVariants = cva("font-medium", {
  variants: {
    level: {
      h1: "text-xl/7 tracking-[-0.02em]",
      h2: "text-base/5.5",
      h3: "text-sm",
    },
  },
  defaultVariants: {
    level: "h1",
  },
})

export type HeadingVariants = VariantProps<typeof headingVariants>
