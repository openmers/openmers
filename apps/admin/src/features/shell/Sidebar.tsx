import { cn, Input, Kbd, Text, Tooltip } from "@openmers/ui"
import { ChevronLeft, Search, Settings } from "@openmers/ui/icons"
import { Link, useMatchRoute } from "@tanstack/react-router"
import { Fragment, useState } from "react"
import { type NavItem, navItems, SETTINGS_GROUP } from "../../lib/nav"
import { MORE_SETTINGS_SECTION, settingsSections } from "../../lib/navSettings"
import { usePermissions } from "../../lib/permissions"
import { AppsNav } from "./AppsNav"

const isSettings = (item: NavItem) => item.group === SETTINGS_GROUP

/** Group settings entries by section title; unmatched entries go to More. */
function groupSettings(items: NavItem[]) {
  const groups: { title: string; items: NavItem[] }[] = []
  const placed = new Set<string>()
  for (const section of settingsSections) {
    const sectionItems = section.labels
      .map((label) => items.find((item) => item.label === label))
      .filter((item): item is NavItem => !!item)
    if (!sectionItems.length) continue
    for (const item of sectionItems) placed.add(item.to)
    groups.push({ title: section.title, items: sectionItems })
  }
  const more = items.filter((item) => !placed.has(item.to))
  if (more.length) groups.push({ title: MORE_SETTINGS_SECTION, items: more })
  return groups
}

/** True when the current route is one of the Settings entries (or below one). */
export function useInSettings() {
  const matchRoute = useMatchRoute()
  return navItems.some((item) => isSettings(item) && !!matchRoute({ to: item.to, fuzzy: true }))
}

const railLink =
  "txt-compact-small-plus flex items-center gap-2 rounded-lg px-2 py-1.5 text-nav-foreground hover:bg-nav-hover data-[status=active]:bg-nav-active data-[status=active]:text-fg-on-color"

// Inactive rail icons stay faded while the Settings panel is open.
const railDim = "text-nav-muted hover:text-fg-on-color"

// Dark flyout shown beside the icon rail on hover.
const railTip =
  "txt-compact-small-plus rounded-xl border border-nav-active bg-nav px-3 py-2 text-fg-on-color"

const mainPaths = navItems
  .flatMap((item) => [item, ...(item.children ?? [])])
  .map((item) => item.to)

type NavProps = { className?: string }

/** Dark main sidebar; collapses to an icon rail while a Settings screen is open. */
export function Sidebar({ className, onSearch }: NavProps & { onSearch: () => void }) {
  const { canOpen: visible } = usePermissions()
  const collapsed = useInSettings()
  const matchRoute = useMatchRoute()
  const shown = navItems.filter(visible)
  const main = shown.filter((item) => !isSettings(item))
  const isActive = (to: string) => !!matchRoute({ to, fuzzy: true })
  const isOpen = (item: NavItem) =>
    isActive(item.to) || (item.children?.some((child) => isActive(child.to)) ?? false)
  // Only the closest entry lights up: "/stock" stays plain while "/stock/transfers" is open.
  const activeOptions = (to: string) => ({
    exact: mainPaths.some((path) => path.startsWith(`${to}/`) && isActive(path)),
  })
  const firstSetting = shown.find(isSettings)
  const label = cn(collapsed && "sr-only")
  return (
    <nav
      aria-label="Main"
      className={cn(
        "flex shrink-0 flex-col gap-1 bg-nav p-2 text-nav-foreground",
        collapsed ? "w-15 border-r border-nav-hover" : "w-55",
        className,
      )}
    >
      <Text size="small" weight="plus" className={cn("px-2 py-2 text-fg-on-color", label)}>
        Openmers
      </Text>
      <button
        type="button"
        aria-label="Search"
        aria-haspopup="dialog"
        onClick={onSearch}
        className="txt-compact-small mb-2 flex items-center gap-2 rounded-lg bg-nav-hover px-2 py-1.5 text-nav-muted hover:bg-nav-active"
      >
        <Search />
        <span className={cn("flex-1 text-left", label)}>Search</span>
        <Kbd
          aria-hidden
          className={cn("border-transparent bg-nav-hover text-nav-foreground", label)}
        >
          Ctrl K
        </Kbd>
      </button>
      <div
        data-testid="main-nav-scroll"
        className="flex min-h-0 flex-1 flex-col gap-1 overflow-y-auto [scrollbar-width:thin] [scrollbar-color:var(--color-nav-active)_transparent]"
      >
        {main.map((item, index) => (
          <Fragment key={item.to}>
            {item.group && item.group !== main[index - 1]?.group ? (
              <Text
                size="xsmall"
                weight="plus"
                className={cn("px-2 pt-4 pb-1 text-nav-muted", label)}
              >
                {item.group}
              </Text>
            ) : null}
            <Tooltip
              content={item.label}
              side="right"
              className={railTip}
              disabled={!collapsed}
              asChild
            >
              <Link
                to={item.to}
                activeOptions={activeOptions(item.to)}
                className={cn(railLink, collapsed && railDim)}
              >
                {item.icon ? <item.icon /> : null}
                <span className={label}>{item.label}</span>
              </Link>
            </Tooltip>
            {item.children && isOpen(item)
              ? item.children.filter(visible).map((child) => (
                  <Link
                    key={child.to}
                    to={child.to}
                    activeOptions={activeOptions(child.to)}
                    className={cn(railLink, "pl-7", collapsed && "hidden")}
                  >
                    <span>{child.label}</span>
                  </Link>
                ))
              : null}
          </Fragment>
        ))}
        {collapsed ? null : <AppsNav linkClass={railLink} />}
        {firstSetting ? (
          <Tooltip
            content={SETTINGS_GROUP}
            side="right"
            className={railTip}
            disabled={!collapsed}
            asChild
          >
            <Link
              to={firstSetting.to}
              className={cn("mt-auto", railLink, collapsed && "bg-nav-active text-fg-on-color")}
            >
              <Settings />
              <span className={label}>{SETTINGS_GROUP}</span>
            </Link>
          </Tooltip>
        ) : null}
      </div>
    </nav>
  )
}

/** Second panel listing the Settings entries; rendered only while a Settings screen is open. */
export function SettingsNav({ className }: NavProps) {
  const { canOpen: visible } = usePermissions()
  const [filter, setFilter] = useState("")
  const needle = filter.trim().toLowerCase()
  const items = navItems.filter(
    (item) => isSettings(item) && visible(item) && item.label.toLowerCase().includes(needle),
  )
  return (
    <nav
      aria-label={SETTINGS_GROUP}
      className={cn("flex w-60 shrink-0 flex-col gap-1 bg-nav p-2 text-nav-foreground", className)}
    >
      <Link
        to="/home"
        aria-label="Back to home"
        className="txt-compact-medium-plus flex items-center gap-2 rounded-lg px-2 py-2 text-fg-on-color hover:bg-nav-hover"
      >
        <ChevronLeft />
        {SETTINGS_GROUP}
      </Link>
      <div className="mb-2">
        <Input
          type="search"
          size="small"
          className="border-transparent bg-nav-hover text-fg-on-color placeholder:text-nav-muted"
          aria-label="Filter settings"
          placeholder="Search settings"
          value={filter}
          onChange={(event) => setFilter(event.target.value)}
        />
      </div>
      <div
        data-testid="settings-nav-scroll"
        className="flex min-h-0 flex-1 flex-col gap-1 overflow-y-auto [scrollbar-width:thin] [scrollbar-color:var(--color-nav-active)_transparent]"
      >
        {groupSettings(items).map((section) => (
          <div key={section.title} className="flex flex-col gap-1">
            <Text
              size="xsmall"
              weight="plus"
              className="px-2 pt-3 pb-0.5 text-nav-muted"
              role="heading"
              aria-level={2}
            >
              {section.title}
            </Text>
            {section.items.map((item) => (
              <Link key={item.to} to={item.to} className={railLink}>
                {item.icon ? <item.icon /> : null}
                {item.label}
              </Link>
            ))}
          </div>
        ))}
      </div>
    </nav>
  )
}
