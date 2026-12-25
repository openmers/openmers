import { m } from "../paraglide/messages.js"
import { type NavItem, navItems, SETTINGS_GROUP } from "./nav"

export type Crumb = { label: string; to?: string }

const ROUTE_LABELS: Record<string, string> = {
  "/customers/groups": m.customer_groups(),
  "/settings/notifications/customer": m.customer_notifications(),
  "/settings/notifications/staff": m.staff_notifications(),
  "/stock/count": m.count_stock(),
  "/stock/orders/new": m.new(),
}

type Entry = { item: NavItem; parent?: NavItem }

const isSettingsItem = (item: NavItem) => item.group === SETTINGS_GROUP

const flatNav = (items: NavItem[], parent?: NavItem): Entry[] =>
  items.flatMap((item) => [
    { item, parent },
    ...(item.children ? flatNav(item.children, item) : []),
  ])

const matchesPath = (to: string, pathname: string) =>
  pathname === to || pathname.startsWith(`${to}/`)

function decodeSegment(segment: string): string {
  try {
    return decodeURIComponent(segment)
  } catch {
    return segment
  }
}

/** The nav entry a path belongs to: the longest `to` that matches it. */
export function navEntryOf(pathname: string): Entry | undefined {
  let best: Entry | undefined
  for (const entry of flatNav(navItems)) {
    if (!matchesPath(entry.item.to, pathname)) continue
    if (!best || entry.item.to.length > best.item.to.length) best = entry
  }
  return best
}

/** The icon of the menu entry a path belongs to; an entry without one has the icon above it. */
export function navIconOf(pathname: string) {
  const entry = navEntryOf(pathname)
  return entry?.item.icon ?? entry?.parent?.icon
}

/** Breadcrumb trail for the current path, using the nav tree and an optional page title for detail records, with the record page above it. */
export function buildBreadcrumbs(pathname: string, title?: string, parentPage?: Crumb): Crumb[] {
  const clean = (pathname.split(/[?#]/)[0] || "/").replace(/\/+$/, "") || "/"
  const best = navEntryOf(clean)

  if (best && isSettingsItem(best.item)) {
    // The settings menu stands beside the page, so the trail starts at the entry itself.
    // A record page names its record and leads back to its list.
    const record = clean === best.item.to ? "" : title?.trim()
    if (!record) return [{ label: best.item.label }]
    const above = clean.slice(0, clean.lastIndexOf("/"))
    const between = ROUTE_LABELS[above]
    const middle = parentPage ?? (between ? { label: between, to: above } : undefined)
    return [
      { label: best.item.label, to: best.item.to },
      ...(middle ? [middle] : []),
      { label: record },
    ]
  }

  if (!best) {
    const last = clean.split("/").filter(Boolean).at(-1)
    return [{ label: title?.trim() || (last ? decodeSegment(last) : SETTINGS_GROUP) }]
  }

  const { item, parent } = best
  const rest = clean.slice(item.to.length).replace(/^\/+/, "")
  const isDetail = rest.length > 0
  const recordLabel =
    title?.trim() || ROUTE_LABELS[clean] || (rest === "new" ? m.new() : decodeSegment(rest))

  const middle = parentPage ? [parentPage] : []
  if (parent) {
    if (!isDetail) return [{ label: parent.label, to: parent.to }, { label: item.label }]
    return [
      { label: parent.label, to: parent.to },
      { label: item.label, to: item.to },
      ...middle,
      { label: recordLabel },
    ]
  }

  if (!isDetail) return [{ label: item.label }]
  return [{ label: item.label, to: item.to }, ...middle, { label: recordLabel }]
}
