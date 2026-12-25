import { Sparkles, X } from "lucide-react"
import type { ComponentProps } from "react"
import { m } from "../../paraglide/messages.js"
import { cn } from "../../utils/cn"

/** Something worth doing next; the child is the link or the button that does it. */
export function Suggestion({
  className,
  children,
  onDismiss,
  ...props
}: ComponentProps<"li"> & { onDismiss?: () => void }) {
  return (
    <li
      data-slot="suggestion"
      className={cn(
        "flex min-h-9 items-center gap-2 bg-magic-surface ps-3 text-sm text-magic-foreground first:rounded-t-(--radius-control) last:rounded-b-(--radius-control) [&>a]:min-w-0 [&>a]:flex-1 [&>a]:py-2 [&>a]:hover:underline",
        className,
      )}
      {...props}
    >
      <Sparkles aria-hidden className="size-4 shrink-0 text-magic-icon" />
      {children}
      {onDismiss ? (
        <button
          type="button"
          aria-label={m.dismiss()}
          onClick={onDismiss}
          className="me-1.5 grid size-6 shrink-0 place-items-center rounded-full outline-none hover:bg-magic focus-visible:outline-2 focus-visible:outline-ring focus-visible:outline-solid"
        >
          <X aria-hidden className="size-3.5" />
        </button>
      ) : null}
    </li>
  )
}

/** Stacks suggestions into one block. */
export function SuggestionGroup({ className, ...props }: ComponentProps<"ul">) {
  return <ul className={cn("flex w-full flex-col", className)} {...props} />
}
