import type { CartConfig } from "@openmers/contract/offers"

/** A drawn shop with the cart slid in over it. */
export function CartPicture({ config }: { config: CartConfig }) {
  const { background, color, accent, buttonColor, tiers, topText } = config
  const panel = { background: background ?? undefined, color: color ?? undefined }
  const strong = { background: accent ?? undefined }
  const button = { background: buttonColor ?? undefined }
  const row = (
    <span className="flex items-center gap-2">
      <span className="size-6 shrink-0 rounded bg-current/15" />
      <span className="h-1.5 flex-1 rounded-full bg-current/15" />
      <span className="h-1.5 w-5 rounded-full bg-current/25" />
    </span>
  )
  return (
    <span aria-hidden className="flex h-48 justify-end overflow-hidden rounded-lg border bg-muted">
      <span
        className="flex w-3/5 flex-col gap-2 bg-background p-3 text-foreground text-xs shadow-(--elevation-flyout)"
        style={panel}
      >
        {topText ? <span className="truncate text-center">{topText}</span> : null}
        {tiers.length > 0 ? (
          <span className="flex gap-1">
            <span className="h-1.5 flex-1 rounded-full bg-primary" style={strong} />
            <span className="h-1.5 flex-1 rounded-full bg-current/15" />
          </span>
        ) : null}
        {row}
        {row}
        <span className="mt-auto h-6 rounded bg-primary" style={button} />
      </span>
    </span>
  )
}
