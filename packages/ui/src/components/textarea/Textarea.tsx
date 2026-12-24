import type { ComponentProps } from "react"
import { Textarea as BaseTextarea } from "../../ui/textarea"
import { cn } from "../../utils/cn"

export function Textarea({ className, ...rest }: ComponentProps<"textarea">) {
  return (
    <BaseTextarea
      className={cn("user-invalid:shadow-(--elevation-input-error)", className)}
      {...rest}
    />
  )
}
