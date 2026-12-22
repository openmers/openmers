import { createFileRoute, redirect } from "@tanstack/react-router"
import { coreSettingsNavItems } from "../../../lib/navSettings"
import { can } from "../../../lib/permissions"

/** Opens the first settings screen the admin's role includes. */
export const Route = createFileRoute("/_app/settings/")({
  beforeLoad: ({ context }) => {
    const { permissions, globalPermissions } = context.session
    const first = coreSettingsNavItems.find((item) =>
      can(item.global ? globalPermissions : permissions, item.permission),
    )
    throw redirect({ to: first?.to ?? "/settings/store" })
  },
})
