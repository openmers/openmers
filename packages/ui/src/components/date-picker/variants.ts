import { cva } from "class-variance-authority"

export const datePickerGroupVariants = cva("pr-1 pl-1", {
  variants: {
    size: { small: "h-7", base: "" },
  },
  defaultVariants: { size: "base" },
})

export const datePickerContentVariants = cva("p-3")
