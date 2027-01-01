import type { ComponentProps } from "react"
import { cn } from "../../utils/cn"

/** The name of a record, written in place at heading size. */
export function TitleInput({ className, ...props }: ComponentProps<"input">) {
  return (
    <input
      type="text"
      data-slot="title-input"
      className={cn(
        "squircle -mx-2 h-10 w-[calc(100%+1rem)] min-w-0 rounded-(--radius-control) bg-transparent px-2 font-medium text-2xl/8 tracking-[-0.02em] outline-none transition-[background-color,box-shadow] duration-100 placeholder:text-placeholder hover:bg-muted focus-visible:bg-background focus-visible:shadow-(--elevation-input-focus) disabled:pointer-events-none aria-invalid:shadow-(--elevation-input-error) dark:focus-visible:bg-card",
        className,
      )}
      {...props}
    />
  )
}
