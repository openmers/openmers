import type { ReactNode } from "react"

/** One part of the open variant; a thin line parts it from the one above. */
export function Section({
  title,
  action,
  children,
}: {
  title: string
  /** At the end of the title's line: a switch or a choice for the whole part. */
  action?: ReactNode
  children?: ReactNode
}) {
  return (
    <section aria-label={title} className="flex flex-col gap-3 border-divider border-t py-5">
      <div className="flex min-h-7 items-center justify-between gap-3">
        <h4 className="font-medium text-sm">{title}</h4>
        {action}
      </div>
      {children}
    </section>
  )
}

export function Chips({ children }: { children: ReactNode }) {
  return <div className="flex flex-wrap gap-2">{children}</div>
}

/** A task on the open variant, done where it stands instead of in a window over the page. */
export function Tool({
  title,
  hint,
  children,
}: {
  title: string
  hint: string
  children: ReactNode
}) {
  return (
    <section
      aria-label={title}
      className="squircle mb-4 flex flex-col gap-3 rounded-(--radius-popover) bg-muted p-3"
    >
      <div className="flex flex-col gap-0.5">
        <h4 className="font-medium text-sm">{title}</h4>
        <p className="text-muted-foreground text-sm">{hint}</p>
      </div>
      {children}
    </section>
  )
}
