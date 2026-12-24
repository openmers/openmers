import type * as React from "react"
import { cn } from "../utils/cn"

function Textarea({ className, ...props }: React.ComponentProps<"textarea">) {
  return (
    <textarea
      data-slot="textarea"
      className={cn(
        "squircle flex field-sizing-content min-h-16 w-full rounded-(--radius-control) bg-background px-3 py-1.5 text-[1rem] shadow-(--elevation-input) transition-[box-shadow,background-color] duration-100 outline-none placeholder:text-placeholder hover:bg-muted focus-visible:bg-background focus-visible:shadow-(--elevation-input-focus) disabled:cursor-not-allowed disabled:bg-muted disabled:text-disabled-foreground aria-invalid:shadow-(--elevation-input-error) aria-invalid:focus-visible:shadow-(--elevation-input-error-focus) md:text-sm dark:bg-card dark:hover:bg-accent dark:focus-visible:bg-card",
        className,
      )}
      {...props}
    />
  )
}

export { Textarea }
