import type { GiftConfig } from "@openmers/contract/offers"
import { Gift } from "@openmers/ui/icons"
import { m } from "../../paraglide/messages.js"

/** The card about the gift, under a drawn button. */
export function GiftPicture({ config }: { config: GiftConfig }) {
  const { heading, badge, background, color, accent, accentText } = config
  const card = {
    background: background ?? undefined,
    color: color ?? undefined,
    borderColor: accent ?? undefined,
  }
  const strong = { background: accent ?? undefined, color: accentText ?? undefined }
  return (
    <span
      aria-hidden
      className="flex h-48 flex-col justify-center gap-3 overflow-hidden rounded-lg border bg-background p-4 text-foreground text-xs"
    >
      <span className="h-1.5 w-2/3 rounded-full bg-muted" />
      <span className="h-6 shrink-0 rounded bg-primary" />
      <span className="flex items-center gap-3 rounded-lg border p-2" style={card}>
        <span className="grid size-12 shrink-0 place-items-center rounded bg-current/10">
          <Gift className="size-5" />
        </span>
        <span className="flex min-w-0 flex-1 flex-col gap-2">
          <span className="truncate font-medium">{heading || m.offers_gift()}</span>
          <span className="h-1.5 w-16 rounded-full bg-current/15" />
        </span>
        <span
          className="shrink-0 rounded-full bg-primary px-2 text-primary-foreground"
          style={strong}
        >
          {badge || m.free()}
        </span>
      </span>
    </span>
  )
}
