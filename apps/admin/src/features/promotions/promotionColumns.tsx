import { createDataTableColumnHelper, StatusBadge } from "@openmers/ui"
import { Gift, type LucideIcon, ShoppingCart, Tag, Truck } from "@openmers/ui/icons"
import { formatDate } from "../../lib/format"
import { m } from "../../paraglide/messages.js"
import { PromotionChannelsCell } from "./PromotionChannelsCell"
import type { PromotionListItem } from "./promotionsForm"
import { ACTION_DEFS, CONDITION_DEFS, findDef } from "./promotionsRules"

const column = createDataTableColumnHelper<PromotionListItem>()

type Status = { color: "green" | "orange" | "grey"; label: string }

/** What buyers see of it right now; enabled alone does not say that its dates are over. */
function statusOf(promotion: PromotionListItem): Status {
  const { enabled, startsAt, endsAt, used, usageLimit } = promotion
  if (!enabled) return { color: "grey", label: m.disabled() }
  if (usageLimit !== null && used >= usageLimit) return { color: "grey", label: m.used_up() }
  if (endsAt !== null && endsAt <= Date.now()) return { color: "grey", label: m.expired() }
  if (startsAt !== null && startsAt > Date.now()) return { color: "orange", label: m.scheduled() }
  return { color: "green", label: m.active() }
}

const ICONS: Record<string, LucideIcon> = {
  linePercent: Tag,
  lineAmount: Tag,
  buyXGetY: Gift,
  orderAmount: ShoppingCart,
  shippingPercent: Truck,
}

const labels = (defs: typeof ACTION_DEFS, codes: string[]) =>
  codes.map((code) => findDef(defs, code)?.label ?? code).join(", ")

/** A percentage without chosen products comes off the order, though the rule is the same. */
const offOrder = ({ actionCodes, discountClasses }: PromotionListItem) =>
  actionCodes.join() === "linePercent" && discountClasses.includes("order")

const COMBINES = { product: m.products(), order: m.orders(), shipping: m.shipping() }
export const promotionColumns = [
  column.accessor("name", { header: m.name() }),
  column.accessor("couponCode", {
    header: m.coupon_code(),
    cell: ({ row }) =>
      row.original.couponCode ??
      (row.original.uniqueCodes ? m.one_time_codes() : m.applies_by_itself()),
  }),
  column.accessor("actionCodes", {
    header: m.type(),
    cell: ({ row }) => {
      const order = offOrder(row.original)
      const Icon = ICONS[order ? "orderAmount" : (row.original.actionCodes[0] ?? "")]
      return (
        <span className="flex items-center gap-2">
          {Icon ? <Icon aria-hidden className="size-4 shrink-0" /> : null}
          {order ? m.percent_off_the_order() : labels(ACTION_DEFS, row.original.actionCodes) || "—"}
        </span>
      )
    },
  }),
  column.accessor("conditionCodes", {
    header: m.only_for(),
    cell: ({ row }) => labels(CONDITION_DEFS, row.original.conditionCodes) || m.everyone(),
  }),
  column.accessor("enabled", {
    header: m.status(),
    cell: ({ row }) => {
      const { color, label } = statusOf(row.original)
      return <StatusBadge color={color}>{label}</StatusBadge>
    },
  }),
  column.accessor("startsAt", {
    header: m.starts(),
    cell: ({ row }) => (row.original.startsAt ? formatDate(row.original.startsAt) : "—"),
  }),
  column.accessor("endsAt", {
    header: m.ends(),
    cell: ({ row }) => (row.original.endsAt ? formatDate(row.original.endsAt) : "—"),
  }),
  column.accessor("used", {
    header: m.usage(),
    cell: ({ row }) => `${row.original.used} / ${row.original.usageLimit ?? "∞"}`,
  }),
  column.accessor("combinesWith", {
    header: m.combines_with(),
    cell: ({ row }) => {
      const { combinesWith, stackable } = row.original
      const kinds = combinesWith?.map((kind) => COMBINES[kind]).join(", ")
      return kinds === "" ? "—" : (kinds ?? (stackable ? m.any_other() : "—"))
    },
  }),
  column.display({
    id: "channels",
    header: m.channels(),
    cell: ({ row }) => <PromotionChannelsCell publicId={row.original.publicId} />,
  }),
]

export const selectablePromotionColumns = [column.select(), ...promotionColumns]
