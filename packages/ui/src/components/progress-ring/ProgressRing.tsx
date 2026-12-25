import type * as React from "react"
import { cn } from "../../utils/cn"

/** Progress in the space of an icon. Takes the colour of the text around it. */
function ProgressRing({
  className,
  value,
  max = 100,
  ...props
}: Omit<React.ComponentProps<"svg">, "max"> & { value: number; max?: number }) {
  const share = max > 0 ? Math.min(1, Math.max(0, value / max)) : 0
  return (
    <svg
      data-slot="progress-ring"
      role="progressbar"
      aria-valuenow={value}
      aria-valuemin={0}
      aria-valuemax={max}
      viewBox="0 0 16 16"
      fill="none"
      stroke="currentColor"
      strokeWidth="2.25"
      className={cn("size-4 shrink-0 -rotate-90", className)}
      {...props}
    >
      <circle cx="8" cy="8" r="6" opacity="0.25" />
      {share > 0 && (
        <circle
          cx="8"
          cy="8"
          r="6"
          pathLength="1"
          strokeLinecap="round"
          strokeDasharray={`${share} 1`}
          className="transition-[stroke-dasharray] duration-500 ease-(--ease-emphasized)"
        />
      )}
    </svg>
  )
}

export { ProgressRing }
