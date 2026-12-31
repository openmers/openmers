import { type OfferKind, parseOfferConfig } from "@openmers/contract/offers"
import { cn } from "@openmers/ui"

/** A drawn shop with the template in it, so it is known at a glance. */
export function TemplatePicture({
  kind,
  config,
}: {
  kind: OfferKind
  config: Record<string, unknown>
}) {
  const { text, code, buttonLabel, countdown, size, ...look } = parseOfferConfig(kind, config)
  const { background, backgroundEnd, color, buttonColor, buttonTextColor } = look
  const bar = {
    background:
      background && backgroundEnd
        ? `linear-gradient(90deg, ${background}, ${backgroundEnd})`
        : (background ?? undefined),
    color: color ?? undefined,
  }
  const button = { background: buttonColor ?? undefined, color: buttonTextColor ?? undefined }
  return (
    <span
      aria-hidden
      className="flex h-32 flex-col overflow-hidden rounded-lg border bg-background"
    >
      <span
        className={cn(
          "flex min-h-7 items-center justify-center gap-2 bg-primary px-3 text-primary-foreground text-xs",
          size === "large" ? "py-3" : size === "slim" ? "py-1" : "py-2",
        )}
        style={bar}
      >
        <span className="truncate">{text}</span>
        {countdown.kind === "none" ? null : <span className="font-semibold">05:12:40</span>}
        {code ? (
          <span className="rounded border border-current border-dashed px-1.5">{code}</span>
        ) : null}
        {buttonLabel ? (
          <span
            className="shrink-0 rounded bg-primary-foreground px-1.5 text-primary"
            style={button}
          >
            {buttonLabel}
          </span>
        ) : null}
      </span>
      <span className="flex items-center justify-between px-3 py-2">
        <span className="h-2 w-10 rounded-full bg-muted" />
        <span className="h-2 w-6 rounded-full bg-muted" />
      </span>
      <span className="grid flex-1 grid-cols-3 gap-2 px-3 pb-3">
        <span className="rounded bg-muted" />
        <span className="rounded bg-muted" />
        <span className="rounded bg-muted" />
      </span>
    </span>
  )
}
