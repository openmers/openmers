import { cva } from "class-variance-authority"

export const calendarVariants = cva("flex w-fit flex-col gap-2")

export const calendarHeaderVariants = cva("grid grid-cols-[1.75rem_1fr_1.75rem] items-center gap-1")

export const calendarButtonVariants = cva("text-muted-foreground")

export const calendarHeadingVariants = cva("text-center text-sm font-medium")

export const calendarHeadCellVariants = cva(
  "size-8 text-center align-middle text-[0.6875rem] font-normal text-subtle select-none",
)

export const calendarCellVariants = cva("p-0")

export const calendarDayVariants = cva([
  "squircle relative flex size-8 items-center justify-center rounded-(--radius-day) text-sm outline-none transition-colors duration-100 ease-(--ease-swift)",
  "hover:bg-accent focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-ring focus-visible:outline-solid",
  "data-[today]:font-medium data-[today]:inset-ring data-[today]:inset-ring-border",
  "data-[outside-month]:text-placeholder",
  "data-[selected]:bg-primary data-[selected]:font-semibold data-[selected]:text-primary-foreground data-[selected]:inset-ring-0",
  "data-[disabled]:cursor-default data-[disabled]:text-disabled-foreground data-[disabled]:hover:bg-transparent",
  "data-[unavailable]:cursor-default data-[unavailable]:text-disabled-foreground data-[unavailable]:hover:bg-transparent",
])
