import type { AppGlyph, AppIconChoice } from "@openmers/contract/appIcon"
import { AppIcon } from "@openmers/ui"
import {
  Bell,
  Blocks,
  BookOpen,
  Calendar,
  Camera,
  ChartColumn,
  ClipboardList,
  Clock,
  FileText,
  Gift,
  Globe,
  Heart,
  Image,
  KeyRound,
  ListChecks,
  type LucideIcon,
  Mail,
  MapPin,
  MessageCircle,
  Package,
  Percent,
  Phone,
  QrCode,
  ShieldCheck,
  Sparkles,
  Star,
  Store,
  Tag,
  Ticket,
  Truck,
  Users,
  Wrench,
} from "@openmers/ui/icons"

const GLYPHS: Record<AppGlyph, LucideIcon> = {
  bell: Bell,
  blocks: Blocks,
  book: BookOpen,
  calendar: Calendar,
  camera: Camera,
  chart: ChartColumn,
  checklist: ListChecks,
  clipboard: ClipboardList,
  clock: Clock,
  file: FileText,
  gift: Gift,
  globe: Globe,
  heart: Heart,
  image: Image,
  key: KeyRound,
  mail: Mail,
  message: MessageCircle,
  package: Package,
  percent: Percent,
  phone: Phone,
  pin: MapPin,
  qr: QrCode,
  shield: ShieldCheck,
  sparkles: Sparkles,
  star: Star,
  store: Store,
  tag: Tag,
  ticket: Ticket,
  truck: Truck,
  users: Users,
  wrench: Wrench,
}

/** The same sign without color, in a thin frame: how the dark menu shows it beside its other icons. */
export function StoreAppMenuIcon({ icon }: { icon: AppIconChoice }) {
  const Glyph = GLYPHS[icon.glyph]
  return (
    <span
      data-slot="app-menu-icon"
      className="flex size-4 shrink-0 items-center justify-center rounded-sm bg-sidebar-accent opacity-75 ring-1 ring-current"
    >
      <Glyph aria-hidden className="size-2.75" strokeWidth={2.25} />
    </span>
  )
}

/** The icon an app picked in its `app.json`. */
export function StoreAppIcon({ icon, className }: { icon: AppIconChoice; className?: string }) {
  return <AppIcon icon={GLYPHS[icon.glyph]} color={icon.color} className={className} />
}
