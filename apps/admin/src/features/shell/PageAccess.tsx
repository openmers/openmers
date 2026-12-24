import { Alert } from "@openmers/ui"
import { useLocation } from "@tanstack/react-router"
import type { ReactNode } from "react"
import { navEntryOf } from "../../lib/breadcrumbs"
import { usePermissions } from "../../lib/permissions"
import { m } from "../../paraglide/messages.js"

/** Says so when the signed-in admin's role does not open this screen, instead of an empty list. */
export function PageAccess({ children }: { children: ReactNode }) {
  const pathname = useLocation({ select: (location) => location.pathname })
  const { can, canOpen, ready } = usePermissions()
  const entry = navEntryOf(pathname.replace(/\/+$/, ""))
  if (!ready || !entry || canOpen(entry.item)) return children
  return (
    <Alert variant="warning">
      {can(entry.item.permission)
        ? m.requires_access_to_all_channels()
        : m.your_role_does_not_include_ask_the_shop({ label: entry.item.label })}
    </Alert>
  )
}
