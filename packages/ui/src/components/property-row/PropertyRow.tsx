import type { ComponentProps, ReactNode } from "react"
import { cn } from "../../utils/cn"
import { SelectTrigger } from "../select"

/** One line of what is known about a record: its name at the start, its value at the end. */
export function PropertyRow({
  label,
  htmlFor,
  className,
  children,
}: {
  label: ReactNode
  /** The field the label belongs to; without one the line only tells. */
  htmlFor?: string
  className?: string
  children: ReactNode
}) {
  return (
    <div className={cn("flex min-h-7 items-center justify-between gap-3 text-sm", className)}>
      {htmlFor ? (
        <label htmlFor={htmlFor} className="shrink-0">
          {label}
        </label>
      ) : (
        <span className="shrink-0">{label}</span>
      )}
      <div // the value lines up with plain ones, its hover ground reaches past them
        className="flex min-w-0 justify-end break-words text-end text-subtle has-[>[data-slot=select-trigger]]:-me-2"
      >
        {children}
      </div>
    </div>
  )
}

/** The trigger of a select that reads as a plain value until the pointer is on it. */
export function QuietSelectTrigger({ className, ...rest }: ComponentProps<typeof SelectTrigger>) {
  return (
    <SelectTrigger
      className={cn(
        "h-7! w-auto min-w-0 max-w-full gap-1.5 rounded-full bg-transparent ps-2.5 pe-2 text-subtle shadow-none hover:bg-accent data-open:bg-accent data-open:shadow-none dark:bg-transparent",
        className,
      )}
      {...rest}
    />
  )
}
