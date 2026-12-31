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

/** What a choice of a list looks like: its state, its kind of file, its channel. */
const ICONS: Record<string, LucideIcon> = {
  all: ListFilter,
  active: CircleCheck,
  anonymized: CircleDashed,
  approved: CircleCheck,
  archived: CircleDot,
  cancelled: CircleX,
  completed: CircleCheck,
  disabled: CircleX,
  draft: CircleDashed,
  enabled: CircleCheck,
  on_hold: Clock,
  overdue: Clock,
  pending: Clock,
  placed: ShoppingBag,
  published: CircleCheck,
  received: Inbox,
  refunded: Undo2,
  rejected: CircleX,
  requested: Clock,
  suspended: CircleX,
  to_ship: Truck,

  "image/": Image,
  "video/": Video,
  "application/pdf": FileText,
  other: File,

  email: Mail,
  whatsapp: MessageCircle,
  sms: MessageSquareText,

  physical: Package,
  digital: Download,
  gift_card: Gift,

  orders: ShoppingBag,
  order_lines: ClipboardList,
  customers: Users,
  top_customers: Star,
  stock: Warehouse,
  low_stock: Warehouse,
  promotions: Percent,
}

/** The icon beside a choice; nothing for one it does not know. The words beside it say the same. */
export function OptionIcon({ of }: { of: string }) {
  const Icon = ICONS[of]
  return Icon ? <Icon aria-hidden /> : null
}
