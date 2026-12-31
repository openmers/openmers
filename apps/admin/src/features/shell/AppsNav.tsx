import { cn, Tooltip } from "@openmers/ui"
import { ChevronDown, ChevronRight, Plus } from "@openmers/ui/icons"
import { Link } from "@tanstack/react-router"
import { useState } from "react"
import { Collapse } from "../../components/Collapse"
import { usePermissions } from "../../lib/permissions"
import { readStored, writeStored } from "../../lib/storage"
import { m } from "../../paraglide/messages.js"
import { StoreAppIcon } from "../storeApps/StoreAppIcon"
import { type MenuApp, useAppsMenu } from "../storeApps/useAppsMenu"

const CLOSED = "openmers-apps-closed"

/**
 * The shop's own apps that this admin may open, under a title that folds them away; the icon rail shows all.
 * Without any it offers to add one.
 */
export function AppsNav({ linkClass, compact }: { linkClass: string; compact: boolean }) {
  const apps = useAppsMenu()
  const { can } = usePermissions()
  const [open, setOpen] = useState(() => readStored(CLOSED) === null)
  const manages = can("apps:read")
  if (apps.length === 0 && (compact || !manages)) return null
  const toggle = () => {
    writeStored(CLOSED, open ? "1" : null)
    setOpen(!open)
  }
  const entries = apps.map((app) => (
    <AppEntry key={app.key} app={app} linkClass={linkClass} compact={compact} />
  ))
  if (compact) return <div className="mt-4 flex flex-col">{entries}</div>
  return (
    <>
      <div className="mt-4 flex h-6 shrink-0 items-center justify-between ps-2.5 pe-1 text-xs font-medium text-sidebar-muted">
        <button type="button" aria-expanded={open} onClick={toggle} className={titleButton}>
          {m.apps()}
          <Arrow open={open} />
        </button>
        {manages && apps.length > 0 ? (
          <Link to="/settings/apps" className={titleButton}>
            {m.nav_all_apps()}
            <span className="sr-only">{m.apps()}</span>
            <ChevronRight aria-hidden className="size-3" />
          </Link>
        ) : null}
      </div>
      <Collapse open={open}>
        {entries}
        {apps.length === 0 ? (
          <Link to="/settings/apps" className={linkClass}>
            <Plus />
            {m.add_an_app()}
          </Link>
        ) : null}
      </Collapse>
    </>
  )
}

const titleButton =
  "flex items-center gap-0.5 rounded-sm outline-none transition-colors duration-150 hover:text-sidebar-accent-foreground focus-visible:outline-2 focus-visible:outline-sidebar-ring focus-visible:outline-solid"

function Arrow({ open }: { open: boolean }) {
  const Icon = open ? ChevronDown : ChevronRight
  return <Icon aria-hidden className="size-3" />
}

/** A dot marks an app, or a new version of it, that was not opened in this browser yet. */
function AppEntry(props: { app: MenuApp; linkClass: string; compact: boolean }) {
  const { app, linkClass, compact } = props
  const stored = `openmers-app-opened:${app.key}`
  const [opened, setOpened] = useState(() => readStored(stored))
  const version = String(app.version)
  const open = () => {
    writeStored(stored, version)
    setOpened(version)
  }
  return (
    <Tooltip content={app.name} side="right" disabled={!compact} asChild>
      <Link to="/apps/$appKey" params={{ appKey: app.key }} className={linkClass} onClick={open}>
        <StoreAppIcon icon={app.icon} />
        <span className={compact ? "sr-only" : "flex-1 truncate"}>{app.name}</span>
        {opened === version ? null : (
          <span
            className={cn("size-1.5 shrink-0 rounded-full bg-sidebar-muted", compact && "hidden")}
          >
            <span className="sr-only">{m.new()}</span>
          </span>
        )}
      </Link>
    </Tooltip>
  )
}
