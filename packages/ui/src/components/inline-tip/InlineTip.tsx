import type { ComponentProps } from "react"
import { cn } from "../../utils/cn"

const bars = {
  info: "bg-muted-foreground",
  warning: "bg-caution-icon",
  error: "bg-critical-icon",
  success: "bg-success-icon",
}

type Props = ComponentProps<"div"> & {
  label: string
  variant?: keyof typeof bars
}

export function InlineTip({ variant = "info", label, className, children, ...rest }: Props) {
  return (
    <div
      className={cn(
        "squircle grid grid-cols-[4px_1fr] items-start gap-3 rounded-(--radius-control) bg-muted p-3 text-sm text-muted-foreground",
        className,
      )}
      {...rest}
    >
      <div role="presentation" className={cn("h-full w-1 rounded-full", bars[variant])} />
      <div className="text-pretty">
        <strong className="font-medium text-foreground">{label}:</strong> {children}
      </div>
    </div>
  )
}
