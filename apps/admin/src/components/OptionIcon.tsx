import {
  CircleCheck,
  CircleDashed,
  CircleDot,
  CircleX,
  ClipboardList,
  Clock,
  Download,
  File,
  FileText,
  Gift,
  Image,
  Inbox,
  ListFilter,
  type LucideIcon,
  Mail,
  MessageCircle,
  MessageSquareText,
  Package,
  Percent,
  ShoppingBag,
  Star,
  Truck,
  Undo2,
  Users,
  Video,
  Warehouse,
} from "@openmers/ui/icons"

const GOOD = "text-success-icon"
const WAIT = "text-caution-icon"
const BAD = "text-destructive"
const BLUE = "text-blue-600"
const QUIET = "text-muted-foreground"

/** What a choice of a list looks like: its state, its kind of file, its channel. */
const ICONS: Record<string, [LucideIcon, string]> = {
  all: [ListFilter, QUIET],
  active: [CircleCheck, GOOD],
  anonymized: [CircleDashed, QUIET],
  approved: [CircleCheck, GOOD],
  archived: [CircleDot, WAIT],
  cancelled: [CircleX, BAD],
  completed: [CircleCheck, GOOD],
  disabled: [CircleX, QUIET],
  draft: [CircleDashed, QUIET],
  enabled: [CircleCheck, GOOD],
  on_hold: [Clock, WAIT],
  overdue: [Clock, BAD],
  pending: [Clock, WAIT],
  placed: [ShoppingBag, BLUE],
  published: [CircleCheck, GOOD],
  received: [Inbox, BLUE],
  refunded: [Undo2, QUIET],
  rejected: [CircleX, BAD],
  requested: [Clock, WAIT],
  suspended: [CircleX, BAD],
  to_ship: [Truck, BLUE],

  "image/": [Image, BLUE],
  "video/": [Video, "text-violet-600"],
  "application/pdf": [FileText, "text-red-600"],
  other: [File, QUIET],

  email: [Mail, BLUE],
  whatsapp: [MessageCircle, "text-green-600"],
  sms: [MessageSquareText, "text-violet-600"],

  physical: [Package, "text-amber-600"],
  digital: [Download, BLUE],
  gift_card: [Gift, "text-pink-600"],

  orders: [ShoppingBag, BLUE],
  order_lines: [ClipboardList, BLUE],
  customers: [Users, "text-violet-600"],
  top_customers: [Star, "text-amber-600"],
  stock: [Warehouse, "text-cyan-600"],
  low_stock: [Warehouse, "text-amber-600"],
  promotions: [Percent, "text-emerald-600"],
}

/** The icon beside a choice; nothing for one it does not know. The words beside it say the same. */
export function OptionIcon({ of }: { of: string }) {
  const [Icon, color] = ICONS[of] ?? []
  return Icon ? <Icon aria-hidden className={color} /> : null
}
