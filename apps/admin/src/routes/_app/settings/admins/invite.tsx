import { createFileRoute } from "@tanstack/react-router"
import { InviteAdminPage } from "../../../../features/admins/InviteAdminPage"

export const Route = createFileRoute("/_app/settings/admins/invite")({
  component: InviteAdminPage,
})
