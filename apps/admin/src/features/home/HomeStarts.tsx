import {
  Button,
  cn,
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@openmers/ui"
import {
  Blocks,
  ChartColumn,
  ChevronDown,
  Layers,
  type LucideIcon,
  Mail,
  Newspaper,
  Package,
  Percent,
  Warehouse,
  X,
} from "@openmers/ui/icons"
import { usePermissions } from "../../lib/permissions"
import { m } from "../../paraglide/messages.js"

export type Start = {
  icon: LucideIcon
  color: string
  /** The ground of its tag. */
  tint: string
  label: string
  ask: string
  permission: string
}

/** The first ones stand in the row, the others in its menu. */
const IN_ROW = 4

const STARTS: Start[] = [
  {
    icon: Package,
    color: "text-blue-600",
    tint: "border-blue-600/25 bg-blue-600/10",
    label: m.start_product(),
    ask: m.start_product_ask(),
    permission: "products:write",
  },
  {
    icon: Percent,
    color: "text-emerald-600",
    tint: "border-emerald-600/25 bg-emerald-600/10",
    label: m.start_discount(),
    ask: m.start_discount_ask(),
    permission: "promotions:write",
  },
  {
    icon: Warehouse,
    color: "text-amber-600",
    tint: "border-amber-600/25 bg-amber-600/10",
    label: m.start_stock(),
    ask: m.start_stock_ask(),
    permission: "reports:read",
  },
  {
    icon: ChartColumn,
    color: "text-cyan-600",
    tint: "border-cyan-600/25 bg-cyan-600/10",
    label: m.start_report(),
    ask: m.start_report_ask(),
    permission: "reports:read",
  },
  {
    icon: Layers,
    color: "text-violet-600",
    tint: "border-violet-600/25 bg-violet-600/10",
    label: m.start_collection(),
    ask: m.start_collection_ask(),
    permission: "products:write",
  },
  {
    icon: Mail,
    color: "text-orange-600",
    tint: "border-orange-600/25 bg-orange-600/10",
    label: m.start_campaign(),
    ask: m.start_campaign_ask(),
    permission: "customers:write",
  },
  {
    icon: Newspaper,
    color: "text-pink-600",
    tint: "border-pink-600/25 bg-pink-600/10",
    label: m.start_blog(),
    ask: m.start_blog_ask(),
    permission: "pages:write",
  },
  {
    icon: Blocks,
    color: "text-red-600",
    tint: "border-red-600/25 bg-red-600/10",
    label: m.start_app(),
    ask: m.start_app_ask(),
    permission: "apps:write",
  },
]

/** Common wishes on a shelf under the message box; a press puts one into the box, where details can follow. */
export function HomeStarts({
  picked,
  onPick,
  disabled,
}: {
  picked: Start | undefined
  onPick: (start: Start) => void
  disabled: boolean
}) {
  const { can } = usePermissions()
  const starts = STARTS.filter(({ permission }) => can(permission))
  const more = starts.slice(IN_ROW)
  if (starts.length === 0) return null
  return (
    <section
      aria-label={m.start_with()}
      className="mx-3 flex items-center gap-1 rounded-b-(--radius-card) bg-card p-1.5 shadow-(--elevation-card) sm:mx-5"
    >
      <div className="flex min-w-0 flex-1 gap-1 overflow-x-auto">
        {starts.slice(0, IN_ROW).map((start) => (
          <Button
            key={start.label}
            type="button"
            size="small"
            variant="transparent"
            aria-pressed={picked === start}
            disabled={disabled}
            onClick={() => onPick(start)}
            className={cn("shrink-0", picked !== start && "text-muted-foreground")}
          >
            <start.icon aria-hidden className={start.color} />
            {start.label}
          </Button>
        ))}
      </div>
      {more.length > 0 ? (
        <DropdownMenu>
          <DropdownMenuTrigger asChild>
            <Button type="button" size="small" variant="secondary" disabled={disabled}>
              {m.more()}
              <ChevronDown aria-hidden />
            </Button>
          </DropdownMenuTrigger>
          <DropdownMenuContent align="end">
            {more.map((start) => (
              <DropdownMenuItem key={start.label} onSelect={() => onPick(start)}>
                <start.icon aria-hidden className={start.color} />
                {start.label}
              </DropdownMenuItem>
            ))}
          </DropdownMenuContent>
        </DropdownMenu>
      ) : null}
    </section>
  )
}

/** The picked wish inside the message box. */
export function StartTag({ start, onRemove }: { start: Start; onRemove: () => void }) {
  return (
    <span
      className={cn(
        "flex h-7 items-center gap-1.5 rounded-(--radius-badge) border ps-2 pe-1 font-medium text-sm",
        start.tint,
      )}
    >
      <start.icon aria-hidden className={cn("size-4", start.color)} />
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
