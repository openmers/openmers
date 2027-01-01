import { cn } from "@openmers/ui"
import type { ReactNode } from "react"
import { pageStackClass } from "./PageContainer"

/** A card of the side column lies flat on the page: a thin line parts it from the next one. */
const flat =
  "flex flex-col divide-y divide-divider *:data-[slot=card]:rounded-none *:data-[slot=card]:bg-transparent *:data-[slot=card]:px-0 *:data-[slot=card]:py-5 *:data-[slot=card]:shadow-none *:first:data-[slot=card]:pt-1 *:last:data-[slot=card]:pb-0"

/**
 * A record's page: its cards on the left, what is known about it as a plain list on the right. It
 * follows the room there is, not the window: the open assistant takes some of it.
 */
export function PageColumns({
  main,
  aside,
  className,
}: {
  main: ReactNode
  aside?: ReactNode
  className?: string
}) {
  return (
    <div data-columns="" className={cn("@container mx-auto w-full max-w-6xl", className)}>
      <div className="flex flex-col items-stretch gap-6 @3xl:flex-row @3xl:items-start @3xl:gap-8 @5xl:gap-12">
        <div className={cn("min-w-0 flex-1", pageStackClass)}>{main}</div>
        {aside ? (
          <aside className={cn("min-w-0 @3xl:sticky @3xl:top-4 @3xl:w-64 @5xl:w-70", flat)}>
            {aside}
          </aside>
        ) : null}
      </div>
    </div>
  )
}
