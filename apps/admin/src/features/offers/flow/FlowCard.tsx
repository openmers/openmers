import { Badge, cn, Switch } from "@openmers/ui"
import { Pencil } from "@openmers/ui/icons"
import { m } from "../../../paraglide/messages.js"
import type { Preview } from "../previewUrl"
import { ShopFrame } from "../ShopFrame"
import { NODE, placeOf } from "./geometry"
import type { FlowNode, FlowPlace } from "./types"

/** One step on the canvas: a small live picture of it, and when it comes. */
export function FlowCard({
  node,
  preview,
  locked,
  onOpen,
  onToggle,
}: {
  node: FlowNode
  /** The shop at this step. */
  preview: Preview
  locked: boolean
  onOpen: (place: FlowPlace) => void
  onToggle: (key: string, on: boolean) => void
}) {
  const { title, icon: Icon, number, text, foot, count, on, toggle, opens } = node
  const place = { ...placeOf(node), ...NODE }
  return (
    <li
      style={place}
      className={cn(
        "squircle absolute flex flex-col gap-2 rounded-(--radius-card) bg-card p-2.5 text-sm shadow-(--elevation-card)",
        opens && "hover:ring-2 hover:ring-ring/30",
      )}
    >
      <div className="flex h-6 shrink-0 items-center gap-2">
        {number ? (
          <span className="grid size-5 place-items-center rounded-full bg-primary text-primary-foreground text-xs">
            {number}
          </span>
        ) : Icon ? (
          <Icon aria-hidden className="size-4 text-muted-foreground" />
        ) : null}
        <span className="min-w-0 flex-1 truncate font-medium">{title}</span>
        {opens ? <Pencil aria-hidden className="size-3.5 text-muted-foreground" /> : null}
        {toggle ? (
          <span className="relative z-10 flex">
            <Switch
              aria-label={title}
              checked={on}
              disabled={locked}
              onCheckedChange={(next) => onToggle(toggle, next)}
            />
          </span>
        ) : null}
      </div>
      <div
        className={cn(
          "min-h-0 flex-1 overflow-hidden rounded-(--radius-inner) border bg-muted",
          !on && "opacity-50",
        )}
      >
        {text || (toggle && !on) ? (
          <p className="grid size-full place-items-center p-3 text-center text-muted-foreground text-xs">
            {on ? text : (text ?? m.offers_off())}
          </p>
        ) : (
          <ShopFrame preview={preview} width={640} still />
        )}
      </div>
      <div className="flex h-5 shrink-0 items-center justify-between gap-2 text-muted-foreground text-xs">
        <span className="truncate">{foot}</span>
        {count ? <Badge className="shrink-0">{count}</Badge> : null}
      </div>
      {opens ? (
        <button
          type="button"
          aria-label={m.offers_flow_open({ step: title })}
          onClick={() => onOpen(opens)}
          className="absolute inset-0 cursor-pointer rounded-(--radius-card) outline-ring focus-visible:outline-2"
        />
      ) : null}
    </li>
  )
}
