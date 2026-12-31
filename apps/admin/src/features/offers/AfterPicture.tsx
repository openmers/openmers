import type { AfterConfig } from "@openmers/contract/offers"
import { Check, ShoppingBag } from "@openmers/ui/icons"
import { m } from "../../paraglide/messages.js"

/** The page after an order, with what is offered on it. */
export function AfterPicture({ config }: { config: AfterConfig }) {
  const { steps, background, color, accent, accentText } = config
  const [first, ...others] = steps
  const card = { background: background ?? undefined, color: color ?? undefined }
  const strong = { background: accent ?? undefined, color: accentText ?? undefined }
  return (
    <span
      aria-hidden
      className="flex h-48 flex-col justify-center gap-3 overflow-hidden rounded-lg border bg-background p-4 text-foreground text-xs"
    >
      <span className="flex items-center gap-2">
        <Check className="size-4" />
        <span className="h-1.5 w-24 rounded-full bg-muted" />
      </span>
      <span className="flex items-center gap-3 rounded-lg border p-3" style={card}>
        <span className="grid size-16 shrink-0 place-items-center rounded bg-current/10">
          <ShoppingBag className="size-5" />
        </span>
        <span className="flex min-w-0 flex-1 flex-col gap-2">
          <span className="truncate font-medium">{first?.heading || m.offers_after()}</span>
          <span className="h-1.5 w-16 rounded-full bg-current/15" />
          <span
            className="self-start rounded bg-primary px-2 py-0.5 text-primary-foreground"
            style={strong}
          >
            {first?.acceptLabel || m.offers_flow_yes()}
          </span>
        </span>
      </span>
      {others.length > 0 ? (
        <span className="flex gap-2">
          {others.map(({ when, heading }, index) => (
            <span
              // biome-ignore lint/suspicious/noArrayIndexKey: drawn once, in order
              key={index}
              className="min-w-0 flex-1 truncate rounded border border-dashed px-2 py-1 text-muted-foreground"
            >
              {when === "declined" ? m.offers_flow_no() : m.offers_flow_yes()}: {heading}
            </span>
          ))}
        </span>
      ) : null}
    </span>
  )
}
