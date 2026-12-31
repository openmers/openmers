import type { PopupConfig } from "@openmers/contract/offers"
import { Gift } from "@openmers/ui/icons"
import { m } from "../../paraglide/messages.js"

/** Slices of a drawn wheel, from the colors of the pop-up. */
const wheel = (accent: string) =>
  `repeating-conic-gradient(${accent} 0 45deg, color-mix(in srgb, ${accent} 25%, transparent) 45deg 90deg)`

/** The window over a drawn shop. */
export function PopupPicture({ config }: { config: PopupConfig }) {
  const { type, badge, heading, buttonLabel, background, color, accent, accentText, place } = config
  const box = { background: background ?? undefined, color: color ?? undefined }
  const strong = { background: accent ?? undefined, color: accentText ?? undefined }
  const slices = { background: wheel(accent ?? "var(--primary)") }
  const field = type === "signup" || type === "wheel" || type === "scratch"
  return (
    <span
      aria-hidden
      className={`flex h-48 overflow-hidden rounded-lg border bg-muted p-4 text-foreground text-xs ${place === "corner" ? "items-end justify-end" : "items-center justify-center"}`}
    >
      <span
        className="flex w-52 flex-col items-center gap-2 rounded-lg border bg-background p-3 text-center shadow-md"
        style={box}
      >
        {type === "wheel" ? <span className="size-14 rounded-full" style={slices} /> : null}
        {type === "scratch" ? (
          <span className="grid h-10 w-full place-items-center rounded bg-current/15">
            <Gift className="size-4" />
          </span>
        ) : null}
        {badge ? (
          <span className="rounded-full bg-primary px-2 text-primary-foreground" style={strong}>
            {badge}
          </span>
        ) : null}
        <span className="line-clamp-2 font-medium">{heading || m.offers_popup()}</span>
        {type === "products" ? (
          <span className="grid w-full grid-cols-3 gap-1.5">
            <span className="h-10 rounded bg-current/10" />
            <span className="h-10 rounded bg-current/10" />
            <span className="h-10 rounded bg-current/10" />
          </span>
        ) : null}
        {field ? <span className="h-5 w-full rounded border border-current/30" /> : null}
        {type === "products" ? null : (
          <span
            className="w-full truncate rounded bg-primary px-2 py-1 text-primary-foreground"
            style={strong}
          >
            {buttonLabel || config.answers[0]?.text || m.offers_button()}
          </span>
        )}
      </span>
    </span>
  )
}
