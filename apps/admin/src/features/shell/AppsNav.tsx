import { cn } from "@openmers/ui"
import { ChevronRight } from "@openmers/ui/icons"
import { Link } from "@tanstack/react-router"
import { useState } from "react"
import { usePermissions } from "../../lib/permissions"
import { readStored, writeStored } from "../../lib/storage"
import { m } from "../../paraglide/messages.js"
import { StoreAppMenuIcon } from "../storeApps/StoreAppIcon"
import { type MenuApp, useAppsMenu } from "../storeApps/useAppsMenu"

const title = "flex items-center gap-1 px-2.5 pt-4 pb-1.5 text-xs font-medium text-sidebar-muted"

/** Main menu entries of the shop's own apps that this admin may open; hidden on the icon rail. The title stays without any, as the way to add one. */
export function AppsNav({ linkClass }: { linkClass: string }) {
  const apps = useAppsMenu()
  const { can } = usePermissions()
  if (apps.length === 0 && !can("apps:read")) return null
  return (
    <>
      {can("apps:read") ? (
        <Link
          to="/settings/apps"
          className={cn(
            title,
            "outline-none hover:text-sidebar-accent-foreground focus-visible:underline",
          )}
        >
          {m.apps()}
          <ChevronRight aria-hidden className="size-3" />
        </Link>
      ) : (
        <span className={title}>{m.apps()}</span>
      )}
      {apps.map((app) => (
        <AppEntry key={app.key} app={app} linkClass={linkClass} />
      ))}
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
