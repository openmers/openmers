import { cva } from "class-variance-authority"

export const progressAccordionItemVariants = cva("border-divider not-last:border-b")

export const progressAccordionHeaderVariants = cva(
  "group flex w-full flex-1 items-center gap-3 px-4 py-1 text-sm font-medium",
)

export const progressAccordionIndicatorVariants = cva(
  "flex size-8 items-center justify-center text-placeholder group-data-open:text-foreground data-[status=completed]:text-success-icon",
)

export const progressAccordionContentVariants = cva([
  "overflow-hidden pe-4 ps-15 text-sm",
  "data-closed:animate-accordion-up data-open:animate-accordion-down",
])
