import type { ComponentProps } from "react"
import { cn } from "../../utils/cn"

export function Code({ className, ...rest }: ComponentProps<"code">) {
  return (
    <code
      className={cn("inline-flex rounded-md bg-accent px-1.5 font-mono text-xs/5", className)}
      {...rest}
    />
  )
}
