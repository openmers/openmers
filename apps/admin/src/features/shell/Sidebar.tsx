import { cn, Input, Kbd, Text, Tooltip } from "@openmers/ui"
import { ChevronLeft, Search, Settings } from "@openmers/ui/icons"
import { Link, useMatchRoute } from "@tanstack/react-router"
import { Fragment, useState } from "react"
import { type NavItem, navItems, SETTINGS_GROUP } from "../../lib/nav"
import { usePermissions } from "../../lib/permissions"
import { MORE_SETTINGS_SECTION, settingsSections } from "../../lib/settingsSections"
import { lower } from "../../lib/text"
import { m } from "../../paraglide/messages.js"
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
  "flex h-7.5 shrink-0 items-center gap-2 rounded-(--radius-item) px-2.5 text-sm text-sidebar-foreground outline-none transition-colors duration-100 hover:bg-sidebar-hover focus-visible:outline-2 focus-visible:outline-sidebar-ring focus-visible:outline-solid data-[status=active]:bg-sidebar-accent data-[status=active]:font-medium data-[status=active]:text-sidebar-accent-foreground data-[status=active]:shadow-(--elevation-nav) [&_svg]:size-4 [&_svg]:shrink-0 [&_svg]:text-sidebar-muted data-[status=active]:[&_svg]:text-sidebar-accent-foreground"

// Inactive rail icons stay faded while the Settings panel is open.
const railDim = "text-sidebar-muted hover:text-sidebar-accent-foreground"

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
      aria-label={m.main()}
      className={cn(
        "flex shrink-0 flex-col gap-1 bg-sidebar px-3 py-2 text-sidebar-foreground",
        collapsed ? "w-15 border-e border-sidebar-border" : "w-55",
        className,
      )}
    >
      <Text
        size="small"
        weight="plus"
        className={cn("px-2.5 pt-2 pb-1 text-sidebar-accent-foreground", label)}
      >
        {m.openmers()}
      </Text>
      <button
        type="button"
        aria-label={m.search()}
        aria-haspopup="dialog"
        onClick={onSearch}
        className="mb-3 flex h-7.5 shrink-0 items-center gap-2 rounded-(--radius-item) bg-sidebar-accent px-2.5 text-sm text-sidebar-muted shadow-(--elevation-nav)"
      >
        <Search />
        <span className={cn("flex-1 text-start", label)}>{m.search()}</span>
        <Kbd aria-hidden className={cn("bg-transparent text-sidebar-muted", label)}>
          {m.ctrl_k()}
        </Kbd>
      </button>
      <div
        data-testid="main-nav-scroll"
        className="flex min-h-0 flex-1 flex-col overflow-y-auto [scrollbar-width:thin] [scrollbar-color:var(--color-sidebar-accent)_transparent]"
      >
        {main.map((item, index) => (
          <Fragment key={item.to}>
            {item.group && item.group !== main[index - 1]?.group ? (
              <Text
                size="xsmall"
                weight="plus"
                className={cn("px-2.5 pt-4 pb-1.5 text-sidebar-muted", label)}
              >
                {item.group}
              </Text>
            ) : null}
            <Tooltip content={item.label} side="right" disabled={!collapsed} asChild>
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
                    className={cn(railLink, "ps-8.5", collapsed && "hidden")}
                  >
                    <span>{child.label}</span>
                  </Link>
                ))
              : null}
          </Fragment>
        ))}
        {collapsed ? null : <AppsNav linkClass={railLink} />}
        {firstSetting ? (
          <Tooltip content={SETTINGS_GROUP} side="right" disabled={!collapsed} asChild>
            <Link
              to={firstSetting.to}
              className={cn(
                "mt-auto",
                railLink,
                collapsed && "bg-sidebar-accent text-sidebar-accent-foreground",
              )}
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
  const needle = lower(filter.trim())
  const items = navItems.filter(
    (item) => isSettings(item) && visible(item) && lower(item.label).includes(needle),
  )
  return (
    <nav
      aria-label={SETTINGS_GROUP}
      className={cn(
        "flex w-60 shrink-0 flex-col gap-1 bg-sidebar px-3 py-2 text-sidebar-foreground",
        className,
      )}
    >
      <Link
        to="/home"
        aria-label={m.back_to_home()}
        className="flex h-9 items-center gap-2 rounded-(--radius-item) px-2.5 text-sm font-medium text-sidebar-accent-foreground hover:bg-sidebar-hover"
      >
        <ChevronLeft />
        {SETTINGS_GROUP}
      </Link>
      <div className="mb-2">
        <Input
          type="search"
          size="small"
          className="bg-sidebar-accent text-sidebar-accent-foreground shadow-(--elevation-nav) placeholder:text-sidebar-muted hover:bg-sidebar-accent focus-visible:bg-sidebar-accent focus-visible:shadow-(--elevation-nav)"
          aria-label={m.filter_settings()}
          placeholder={m.search_settings()}
          value={filter}
          onChange={(event) => setFilter(event.target.value)}
        />
      </div>
      <div
        data-testid="settings-nav-scroll"
        className="flex min-h-0 flex-1 flex-col overflow-y-auto [scrollbar-width:thin] [scrollbar-color:var(--color-sidebar-accent)_transparent]"
      >
        {groupSettings(items).map((section) => (
          <div key={section.title} className="flex flex-col">
            <Text
              size="xsmall"
              weight="plus"
              className="px-2.5 pt-3 pb-1 text-sidebar-muted"
              role="heading"
              aria-level={2}
            >
              {section.title}
            </Text>
            {section.items.map((item) => (
              <Link key={item.to} to={item.to} className={railLink}>
                {item.icon ? <item.icon /> : null}
                <span className="truncate">{item.label}</span>
              </Link>
            ))}
          </div>
        ))}
      </div>
    </nav>
  )
}
