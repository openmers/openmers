import { cn } from "../utils/cn"

/** Fades in after a moment, so that what loads at once never flashes grey. */
const appear =
  "animate-in fade-in-0 fill-mode-both delay-50 duration-150 motion-reduce:animate-none"

function Skeleton({ className, ...props }: React.ComponentProps<"div">) {
  return (
    <div
      data-slot="skeleton"
      className={cn(
        "animate-shimmer rounded-(--radius-badge) bg-linear-to-r bg-size-[200%_100%] from-accent via-muted to-accent motion-reduce:animate-none",
        className,
      )}
      {...props}
    />
  )
}

/** The outline of a card with a few lines; inside a card only the lines are left. */
function SkeletonCard({ className, ...props }: React.ComponentProps<"div">) {
  return (
    <div
      data-slot="skeleton-card"
      className={cn(
        appear,
        "squircle flex w-full flex-col gap-3 overflow-hidden rounded-(--radius-card) bg-card p-4 shadow-(--elevation-card) in-data-[slot=card]:rounded-none in-data-[slot=card]:p-0 in-data-[slot=card]:shadow-none",
        className,
      )}
      {...props}
    >
      <Skeleton className="h-3 w-2/5 shrink-0" />
      <Skeleton className="h-3 w-full shrink-0" />
      <Skeleton className="h-3 w-3/5 shrink-0" />
    </div>
  )
}

/** The outline of a whole page: its title, its button and two cards. */
function SkeletonPage({ className, ...props }: React.ComponentProps<"div">) {
  return (
    <div
      data-slot="skeleton-page"
      className={cn(appear, "flex w-full flex-col gap-4", className)}
      {...props}
    >
      <div className="flex items-start justify-between gap-4">
        <div className="flex min-w-0 flex-1 flex-col gap-2.5">
          <Skeleton className="h-5 w-50 max-w-full" />
          <Skeleton className="h-3 w-70 max-w-full" />
        </div>
        <Skeleton className="h-8 w-28 shrink-0 rounded-full" />
      </div>
      <SkeletonCard className="h-60" />
      <SkeletonCard className="h-30" />
    </div>
  )
}

export { Skeleton, SkeletonCard, SkeletonPage }
