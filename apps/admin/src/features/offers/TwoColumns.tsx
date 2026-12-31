import { cn } from "@openmers/ui"
import type { ReactNode } from "react"

/** Settings, and what they change beside them; one below the other where there is little room. */
export function TwoColumns({
  children,
  aside,
  wide = false,
}: {
  children: ReactNode
  aside: ReactNode
  /** More room for what is beside them. */
  wide?: boolean
}) {
  return (
    <div className="@container">
      <div
        className={cn("grid items-start gap-4", wide ? "@3xl:grid-cols-5" : "@3xl:grid-cols-11")}
      >
        <div
          className={cn(
            "flex min-w-0 flex-col gap-4 @max-3xl:order-last",
            wide ? "@3xl:col-span-2" : "@3xl:col-span-5",
          )}
        >
          {children}
        </div>
        <div
          className={cn(
            "min-w-0 @3xl:sticky @3xl:top-16",
            wide ? "@3xl:col-span-3" : "@3xl:col-span-6",
          )}
        >
          {aside}
        </div>
      </div>
    </div>
  )
}
