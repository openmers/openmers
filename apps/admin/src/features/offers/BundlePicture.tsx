import type { BundleConfig } from "@openmers/contract/offers"
import { cn } from "@openmers/ui"
import { Plus } from "@openmers/ui/icons"

/** Drawn choices of a quantity offer, or products side by side for a set and a mix. */
export function BundlePicture({ config }: { config: BundleConfig }) {
  const { mode, layout, tiers, accent, heading, badgeColor, badgeTextColor } = config
  const border = { borderColor: accent ?? undefined }
  const strong = { background: accent ?? undefined }
  const badge = {
    background: badgeColor ?? accent ?? undefined,
    color: badgeTextColor ?? undefined,
  }
  const chosen = Math.max(
    0,
    tiers.findIndex(({ selected }) => selected),
  )
  return (
    <span
      aria-hidden
      className="flex h-48 flex-col justify-center gap-2.5 overflow-hidden rounded-lg border bg-background p-4 text-foreground text-xs"
    >
      {heading ? (
        <span className="shrink-0 truncate text-center font-medium">{heading}</span>
      ) : null}
      {mode === "quantity" ? (
        <span className={cn("gap-3", layout === "grid" ? "grid grid-cols-2" : "flex flex-col")}>
          {tiers.map((tier, index) => (
            <span
              // biome-ignore lint/suspicious/noArrayIndexKey: a drawing, its rows never move
              key={index}
              style={index === chosen ? border : undefined}
              className={cn(
                "relative flex items-center gap-2 rounded border-2 px-2",
                layout === "grid" ? "h-14 justify-center" : "h-6",
                index === chosen ? "border-primary" : "border-border",
              )}
            >
              <span className="font-medium">{tier.quantity}×</span>
              <span className="h-1.5 w-10 rounded-full bg-current/15" />
              {tier.badge ? (
                <span
                  style={badge}
                  className="absolute end-2 -top-2.5 max-w-28 truncate rounded-full bg-primary px-1.5 text-primary-foreground"
                >
                  {tier.badge}
                </span>
              ) : null}
            </span>
          ))}
        </span>
      ) : (
        <span className="flex items-center justify-center gap-2">
          {[0, 1, 2].map((item) => (
            <span key={item} className="contents">
              {item > 0 && mode === "set" ? (
                <Plus className="size-3 text-muted-foreground" />
              ) : null}
              <span className="size-12 rounded bg-current/10" />
            </span>
          ))}
        </span>
      )}
      <span className="h-6 shrink-0 rounded bg-primary" style={strong} />
    </span>
  )
}
