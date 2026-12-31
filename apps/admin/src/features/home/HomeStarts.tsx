import { cn } from "@openmers/ui"
import {
  Blocks,
  ChartColumn,
  Layers,
  type LucideIcon,
  Mail,
  Newspaper,
  Package,
  Percent,
  Warehouse,
  X,
} from "@openmers/ui/icons"
import { Rise } from "../../components/Rise"
import { usePermissions } from "../../lib/permissions"
import { m } from "../../paraglide/messages.js"

export type Start = {
  icon: LucideIcon
  color: string
  /** The ground of its tag in the message box. */
  tint: string
  label: string
  ask: string
  permission: string
}

const STARTS: Start[] = [
  {
    icon: Package,
    color: "text-blue-600 fill-blue-600/20",
    tint: "border-blue-600/25 bg-blue-600/10",
    label: m.start_product(),
    ask: m.start_product_ask(),
    permission: "products:write",
  },
  {
    icon: Layers,
    color: "text-violet-600 fill-violet-600/20",
    tint: "border-violet-600/25 bg-violet-600/10",
    label: m.start_collection(),
    ask: m.start_collection_ask(),
    permission: "products:write",
  },
  {
    icon: Percent,
    color: "text-emerald-600 fill-emerald-600/20",
    tint: "border-emerald-600/25 bg-emerald-600/10",
    label: m.start_discount(),
    ask: m.start_discount_ask(),
    permission: "promotions:write",
  },
  {
    icon: Mail,
    color: "text-orange-600 fill-orange-600/20",
    tint: "border-orange-600/25 bg-orange-600/10",
    label: m.start_campaign(),
    ask: m.start_campaign_ask(),
    permission: "customers:write",
  },
  {
    icon: Newspaper,
    color: "text-pink-600 fill-pink-600/20",
    tint: "border-pink-600/25 bg-pink-600/10",
    label: m.start_blog(),
    ask: m.start_blog_ask(),
    permission: "pages:write",
  },
  {
    icon: Warehouse,
    color: "text-amber-600 fill-amber-600/20",
    tint: "border-amber-600/25 bg-amber-600/10",
    label: m.start_stock(),
    ask: m.start_stock_ask(),
    permission: "reports:read",
  },
  {
    icon: ChartColumn,
    color: "text-cyan-600 fill-cyan-600/20",
    tint: "border-cyan-600/25 bg-cyan-600/10",
    label: m.start_report(),
    ask: m.start_report_ask(),
    permission: "reports:read",
  },
  {
    icon: Blocks,
    color: "text-red-600 fill-red-600/20",
    tint: "border-red-600/25 bg-red-600/10",
    label: m.start_app(),
    ask: m.start_app_ask(),
    permission: "apps:write",
  },
]

/** Common wishes under the message box; a press puts one into the box, where details can follow. */
export function HomeStarts({
  onPick,
  disabled,
}: {
  onPick: (start: Start) => void
  disabled: boolean
}) {
  const { can } = usePermissions()
  return (
    <section
      aria-label={m.start_with()}
      className="grid grid-cols-4 gap-x-2 gap-y-4 sm:grid-cols-8"
    >
      {STARTS.filter(({ permission }) => can(permission)).map((start, order) => (
        <Rise key={start.label} order={order}>
          <button
            type="button"
            disabled={disabled}
            onClick={() => onPick(start)}
            className="group flex w-full flex-col items-center gap-2 rounded-(--radius-item) text-center text-xs outline-none focus-visible:outline-2 focus-visible:outline-ring focus-visible:outline-solid disabled:opacity-50"
          >
            <span className="squircle grid size-11 place-items-center rounded-(--radius-item) bg-card shadow-(--elevation-card) transition-transform duration-200 ease-(--ease-emphasized) group-hover:-translate-y-0.5 group-active:scale-95 motion-reduce:transition-none">
              <start.icon aria-hidden className={cn("size-5", start.color)} />
            </span>
            {start.label}
          </button>
        </Rise>
      ))}
    </section>
  )
}

/** The picked wish inside the message box. */
export function StartTag({ start, onRemove }: { start: Start; onRemove: () => void }) {
  return (
    <span
      className={cn(
        "flex h-7 items-center gap-1.5 rounded-(--radius-badge) border ps-2 pe-1 text-sm font-medium",
        start.tint,
      )}
    >
      <start.icon aria-hidden className={start.color} />
      {start.label}
      <button
        type="button"
        aria-label={m.remove({ name: start.label })}
        onClick={onRemove}
        className="grid size-5 place-items-center rounded-sm outline-none hover:bg-foreground/10 focus-visible:outline-2 focus-visible:outline-ring focus-visible:outline-solid"
      >
        <X aria-hidden className="size-3.5" />
      </button>
    </span>
  )
}
