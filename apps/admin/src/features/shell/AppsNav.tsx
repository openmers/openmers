import { ChevronDown, ChevronRight, Plus } from "@openmers/ui/icons"
import { Link } from "@tanstack/react-router"
import { useState } from "react"
import { usePermissions } from "../../lib/permissions"
import { readStored, writeStored } from "../../lib/storage"
import { m } from "../../paraglide/messages.js"
import { StoreAppMenuIcon } from "../storeApps/StoreAppIcon"
import { type MenuApp, useAppsMenu } from "../storeApps/useAppsMenu"

const CLOSED = "openmers-apps-closed"

/**
 * The shop's own apps that this admin may open, under a title that folds them away; hidden on the icon rail.
 * Without any it offers to add one.
 */
export function AppsNav({ linkClass }: { linkClass: string }) {
  const apps = useAppsMenu()
  const { can } = usePermissions()
  const [open, setOpen] = useState(() => readStored(CLOSED) === null)
  if (apps.length === 0 && !can("apps:read")) return null
  const toggle = () => {
    writeStored(CLOSED, open ? "1" : null)
    setOpen(!open)
  }
  return (
    <>
      <button
        type="button"
        aria-expanded={open}
        onClick={toggle}
        className="mt-3 flex h-7.5 shrink-0 items-center gap-1 rounded-(--radius-item) px-2.5 text-xs font-medium text-sidebar-muted outline-none hover:text-sidebar-accent-foreground focus-visible:outline-2 focus-visible:outline-sidebar-ring focus-visible:outline-solid"
      >
        {m.apps()}
        {open ? (
          <ChevronDown aria-hidden className="size-3" />
        ) : (
          <ChevronRight aria-hidden className="size-3" />
        )}
      </button>
      {open ? apps.map((app) => <AppEntry key={app.key} app={app} linkClass={linkClass} />) : null}
      {open && apps.length === 0 ? (
        <Link to="/settings/apps" className={linkClass}>
          <Plus />
          {m.add_an_app()}
        </Link>
      ) : null}
    </>
  )
}

/** A dot marks an app, or a new version of it, that was not opened in this browser yet. */
function AppEntry({ app, linkClass }: { app: MenuApp; linkClass: string }) {
  const stored = `openmers-app-opened:${app.key}`
  const [opened, setOpened] = useState(() => readStored(stored))
  const version = String(app.version)
  const open = () => {
    writeStored(stored, version)
    setOpened(version)
  }
  return (
    <Link to="/apps/$appKey" params={{ appKey: app.key }} className={linkClass} onClick={open}>
      <StoreAppMenuIcon icon={app.icon} />
      <span className="flex-1 truncate">{app.name}</span>
      {opened === version ? null : (
        <span className="size-1 shrink-0 rounded-full bg-sidebar-muted">
          <span className="sr-only">{m.new()}</span>
        </span>
      )}
    </Link>
  )
}
