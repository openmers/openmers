import { cn, Input, Kbd, Text, Tooltip } from "@openmers/ui"
import { ChevronLeft, PanelLeft, Search, Settings } from "@openmers/ui/icons"
import { Link, useMatchRoute } from "@tanstack/react-router"
import { Fragment, useState } from "react"
import { Collapse } from "../../components/Collapse"
import { type NavItem, navItems, SETTINGS_GROUP } from "../../lib/nav"
import { usePermissions } from "../../lib/permissions"
import { MORE_SETTINGS_SECTION, settingsSections } from "../../lib/settingsSections"
import { readStored, writeStored } from "../../lib/storage"
import { lower } from "../../lib/text"
import { m } from "../../paraglide/messages.js"
import { Mascot } from "../builder/Mascot"
import { AppsNav } from "./AppsNav"
import { Brand } from "./Brand"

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
  "flex h-8 shrink-0 items-center gap-2.5 rounded-(--radius-inner) px-2.5 text-sm font-medium text-sidebar-foreground outline-none transition-colors duration-150 hover:bg-sidebar-hover hover:text-sidebar-accent-foreground focus-visible:outline-2 focus-visible:outline-sidebar-ring focus-visible:-outline-offset-2 focus-visible:outline-solid data-[status=active]:bg-sidebar-accent data-[status=active]:text-sidebar-accent-foreground [&>svg]:size-4 [&>svg]:shrink-0 [&>svg]:text-sidebar-muted hover:[&>svg]:text-sidebar-accent-foreground data-[status=active]:[&>svg]:text-sidebar-accent-foreground"

const groupTitle = "flex h-6 shrink-0 items-center px-2.5 text-sidebar-muted"

export const FOLDED = "openmers-menu-folded"

// Inactive rail icons stay faded while the Settings panel is open.
const railDim = "text-sidebar-muted hover:text-sidebar-accent-foreground"

const mainPaths = navItems
  .flatMap((item) => [item, ...(item.children ?? [])])
  .map((item) => item.to)

type NavProps = { className?: string }

/** Dark main sidebar; an icon rail while a Settings screen is open or when the user folds it. */
export function Sidebar({
  className,
  onSearch,
  foldable = false,
}: NavProps & { onSearch: () => void; foldable?: boolean }) {
  const { canOpen: visible } = usePermissions()
  const inSettings = useInSettings()
  const [folded, setFolded] = useState(() => readStored(FOLDED) !== null)
  const collapsed = inSettings || (foldable && folded)
  const fold = () => {
    writeStored(FOLDED, folded ? null : "1")
    setFolded(!folded)
  }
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
        "flex shrink-0 flex-col gap-1 overflow-hidden whitespace-nowrap bg-sidebar px-3 py-2 text-sidebar-foreground transition-all duration-200 ease-(--ease-emphasized) motion-reduce:transition-none",
        collapsed ? "w-15" : "w-64",
        inSettings && "border-e border-sidebar-border",
        className,
      )}
    >
      <div className={cn("flex shrink-0", collapsed ? "flex-col" : "items-center")}>
        <Brand compact={collapsed} className="h-9 flex-1 px-1.5 text-sidebar-accent-foreground" />
        {foldable && !inSettings ? (
          <Tooltip content={folded ? m.nav_unfold() : m.nav_fold()} side="right" asChild>
            <button
              type="button"
              aria-label={folded ? m.nav_unfold() : m.nav_fold()}
              aria-expanded={!folded}
              onClick={fold}
              className={cn(railLink, !collapsed && "w-8 justify-center px-0")}
            >
              <PanelLeft />
            </button>
          </Tooltip>
        ) : null}
      </div>
      <button
        type="button"
        aria-label={m.search()}
        aria-haspopup="dialog"
        onClick={onSearch}
        className="mt-1 mb-3 flex h-8 shrink-0 items-center gap-2.5 rounded-(--radius-inner) bg-sidebar-hover ps-2.5 pe-1.5 text-sm text-sidebar-muted outline-none ring-1 ring-sidebar-border transition-colors duration-150 ring-inset hover:bg-sidebar-accent hover:text-sidebar-foreground focus-visible:outline-2 focus-visible:outline-sidebar-ring focus-visible:outline-solid"
      >
        <Search className="shrink-0" />
        <span className={cn("flex-1 text-start", label)}>{m.search()}</span>
        <Kbd
          aria-hidden
          className={cn(
            "bg-sidebar-hover text-sidebar-muted ring-1 ring-sidebar-border ring-inset",
            collapsed && "hidden",
          )}
        >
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
              <Text size="xsmall" weight="plus" className={cn(groupTitle, "mt-4", label)}>
                {item.group}
              </Text>
            ) : null}
            <Tooltip content={item.label} side="right" disabled={!collapsed} asChild>
              <Link
                to={item.to}
                activeOptions={activeOptions(item.to)}
                className={cn(railLink, inSettings && railDim)}
              >
                {item.to === "/home" ? (
                  <span className="-mx-1 shrink-0">
                    <Mascot still className="size-6" />
                  </span>
                ) : item.icon ? (
                  <item.icon />
                ) : null}
                <span className={label}>{item.label}</span>
              </Link>
            </Tooltip>
            {item.children ? (
              <Collapse open={!collapsed && isOpen(item)}>
                {item.children.filter(visible).map((child) => (
                  <Link
                    key={child.to}
                    to={child.to}
                    activeOptions={activeOptions(child.to)}
                    className={cn(railLink, "ps-9")}
                  >
                    <span>{child.label}</span>
                  </Link>
                ))}
              </Collapse>
            ) : null}
          </Fragment>
        ))}
        <AppsNav linkClass={railLink} compact={collapsed} />
      </div>
      {firstSetting ? (
        <Tooltip content={SETTINGS_GROUP} side="right" disabled={!collapsed} asChild>
          <Link
            to={firstSetting.to}
            className={cn(
              railLink,
              inSettings && "bg-sidebar-accent text-sidebar-accent-foreground",
            )}
          >
            <Settings />
            <span className={label}>{SETTINGS_GROUP}</span>
          </Link>
        </Tooltip>
      ) : null}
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
        className="flex h-9 items-center gap-2 rounded-(--radius-inner) px-2.5 text-sm font-medium text-sidebar-accent-foreground hover:bg-sidebar-hover"
      >
        <ChevronLeft />
        {SETTINGS_GROUP}
      </Link>
      <div className="mb-2">
        <Input
          type="search"
          size="small"
          className="rounded-(--radius-inner) bg-sidebar-hover text-sidebar-accent-foreground shadow-none ring-1 ring-sidebar-border ring-inset placeholder:text-sidebar-muted hover:bg-sidebar-accent focus-visible:bg-sidebar-accent focus-visible:shadow-none focus-visible:ring-sidebar-ring"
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
          <div key={section.title} className="mb-4 flex flex-col">
            <Text size="xsmall" weight="plus" className={groupTitle} role="heading" aria-level={2}>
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
