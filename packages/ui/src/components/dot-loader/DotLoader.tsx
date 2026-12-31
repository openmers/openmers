import type { ComponentProps } from "react"
import { cn } from "../../utils/cn"

/** Light runs around the nine dots and ends in the middle. */
const DELAYS = [
  "[animation-delay:0ms]",
  "[animation-delay:85ms]",
  "[animation-delay:170ms]",
  "[animation-delay:595ms]",
  "[animation-delay:680ms]",
  "[animation-delay:255ms]",
  "[animation-delay:510ms]",
  "[animation-delay:425ms]",
  "[animation-delay:340ms]",
]

/** Nine small dots while the assistant thinks. Decorative: say in words beside it what goes on. */
export function DotLoader({ className, ...rest }: ComponentProps<"span">) {
  return (
    <span
      data-slot="dot-loader"
      aria-hidden="true"
      className={cn("inline-grid size-3 shrink-0 grid-cols-3 gap-px", className)}
      {...rest}
    >
      {DELAYS.map((delay) => (
        <span
          key={delay}
          className={cn(
            "animate-dot rounded-full bg-current opacity-25 motion-reduce:animate-none",
            delay,
          )}
        />
      ))}
    </span>
  )
}

/** Words that light runs across while the work they name goes on. */
export function GlintText({ className, ...rest }: ComponentProps<"span">) {
  return (
    <span
      data-slot="glint-text"
      className={cn(
        "animate-shimmer bg-linear-to-r bg-size-[200%_100%] from-muted-foreground via-border to-muted-foreground bg-clip-text text-transparent motion-reduce:animate-none",
        className,
      )}
      {...rest}
    />
  )
}
