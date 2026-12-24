import { cva, type VariantProps } from "class-variance-authority"

export const textVariants = cva("", {
  variants: {
    size: {
      xsmall: "text-xs",
      small: "text-sm",
      base: "text-sm",
      large: "text-base",
      xlarge: "text-lg",
    },
    weight: {
      regular: "font-normal",
      plus: "font-medium",
    },
    family: {
      sans: "font-sans",
      mono: "font-mono",
    },
    leading: {
      normal: "",
      compact: "leading-5",
    },
  },
  defaultVariants: {
    family: "sans",
    size: "base",
    weight: "regular",
    leading: "normal",
  },
})

export type TextVariants = VariantProps<typeof textVariants>
