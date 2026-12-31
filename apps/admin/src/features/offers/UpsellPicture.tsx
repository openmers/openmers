import type { UpsellConfig } from "@openmers/contract/offers"
import { cn } from "@openmers/ui"

/** Drawn extras above a drawn button; the first one is ticked. */
export function UpsellPicture({ config }: { config: UpsellConfig }) {
  const { heading, layout, control, accent } = config
  const strong = { background: accent ?? undefined }
  const border = { borderColor: accent ?? undefined }
  const scroll = layout === "scroll"
  return (
    <span
      aria-hidden
      className="flex h-48 flex-col justify-center gap-2.5 overflow-hidden rounded-lg border bg-background p-4 text-foreground text-xs"
    >
      {heading ? <span className="shrink-0 truncate font-medium">{heading}</span> : null}
      <span className={cn("flex gap-2", !scroll && "flex-col")}>
        {[true, false, ...(scroll ? [false] : [])].map((on, index) => (
          <span
            // biome-ignore lint/suspicious/noArrayIndexKey: a drawing, its rows never move
            key={index}
            style={on ? border : undefined}
            className={cn(
              "flex items-center gap-2 rounded border-2 p-1.5",
              scroll && "flex-1 flex-col",
              on ? "border-primary" : "border-border",
            )}
          >
            <span
              className={cn("shrink-0 rounded bg-current/10", scroll ? "h-9 w-full" : "size-7")}
            />
            <span className="h-1.5 w-12 rounded-full bg-current/15" />
            <span
              style={on ? strong : undefined}
              className={cn(
                control === "switch" ? "h-3 w-6 rounded-full" : "size-3 rounded-sm",
                on ? "bg-primary" : "bg-current/15",
                !scroll && "ms-auto",
              )}
            />
          </span>
        ))}
      </span>
      <span className="h-6 shrink-0 rounded bg-primary" />
    </span>
  )
}
