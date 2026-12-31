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
} from "@openmers/ui/icons"
import { Rise } from "../../components/Rise"
import { usePermissions } from "../../lib/permissions"
import { m } from "../../paraglide/messages.js"

type Start = { icon: LucideIcon; color: string; label: string; ask: string; permission: string }

const STARTS: Start[] = [
  {
    icon: Package,
    color: "text-blue-600 fill-blue-600/20",
    label: m.start_product(),
    ask: m.start_product_ask(),
    permission: "products:write",
  },
  {
    icon: Layers,
    color: "text-violet-600 fill-violet-600/20",
    label: m.start_collection(),
    ask: m.start_collection_ask(),
    permission: "products:write",
  },
  {
    icon: Percent,
    color: "text-emerald-600 fill-emerald-600/20",
    label: m.start_discount(),
    ask: m.start_discount_ask(),
    permission: "promotions:write",
  },
  {
    icon: Mail,
    color: "text-orange-600 fill-orange-600/20",
    label: m.start_campaign(),
    ask: m.start_campaign_ask(),
    permission: "customers:write",
  },
  {
    icon: Newspaper,
    color: "text-pink-600 fill-pink-600/20",
    label: m.start_blog(),
    ask: m.start_blog_ask(),
    permission: "pages:write",
  },
  {
    icon: Warehouse,
    color: "text-amber-600 fill-amber-600/20",
    label: m.start_stock(),
    ask: m.start_stock_ask(),
    permission: "reports:read",
  },
  {
    icon: ChartColumn,
    color: "text-cyan-600 fill-cyan-600/20",
    label: m.start_report(),
    ask: m.start_report_ask(),
    permission: "reports:read",
  },
  {
    icon: Blocks,
    color: "text-red-600 fill-red-600/20",
    label: m.start_app(),
    ask: m.start_app_ask(),
    permission: "apps:write",
  },
]

/** Common wishes under the message box; a press asks the assistant for it in a new chat. */
export function HomeStarts({
  onAsk,
  disabled,
}: {
  onAsk: (text: string) => void
  disabled: boolean
}) {
  const { can } = usePermissions()
  return (
    <section
      aria-label={m.start_with()}
      className="grid grid-cols-4 gap-x-2 gap-y-4 sm:grid-cols-8"
    >
      {STARTS.filter(({ permission }) => can(permission)).map(({ icon: Icon, ...start }, order) => (
        <Rise key={start.label} order={order}>
          <button
            type="button"
            disabled={disabled}
            onClick={() => onAsk(start.ask)}
            className="group flex w-full flex-col items-center gap-2 rounded-(--radius-item) text-center text-xs outline-none focus-visible:outline-2 focus-visible:outline-ring focus-visible:outline-solid disabled:opacity-50"
          >
            <span className="squircle grid size-11 place-items-center rounded-(--radius-item) bg-card shadow-(--elevation-card) transition-transform duration-200 ease-(--ease-emphasized) group-hover:-translate-y-0.5 group-active:scale-95 motion-reduce:transition-none">
              <Icon aria-hidden className={cn("size-5", start.color)} />
            </span>
            {start.label}
          </button>
        </Rise>
      ))}
    </section>
  )
}
