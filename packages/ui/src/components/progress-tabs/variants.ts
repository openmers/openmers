import { cva } from "class-variance-authority"

export type ProgressStatus = "not-started" | "in-progress" | "completed"

export const progressTabsListVariants = cva("flex items-center border-b border-divider")

export const progressTabsTriggerVariants = cva([
  "group/trigger inline-flex h-11 w-full max-w-[200px] flex-1 items-center gap-2 overflow-hidden border-e border-divider px-4 text-start text-sm font-medium text-ellipsis whitespace-nowrap text-muted-foreground outline-none transition-colors duration-100",
  "hover:bg-muted focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-ring focus-visible:outline-solid disabled:text-disabled-foreground",
  "data-active:text-foreground",
])

export const progressTabsIndicatorVariants = cva(
  "text-placeholder group-data-active/trigger:text-foreground data-[status=completed]:text-success-icon",
)

export const progressTabsContentVariants = cva("outline-none")
