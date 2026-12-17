import { createFileRoute, redirect } from "@tanstack/react-router"
import { HostShell } from "../../features/builder/HostShell"
import { getAdminMode } from "../../lib/adminMode"

export const Route = createFileRoute("/_host/")({
  beforeLoad: () => {
    if (getAdminMode() !== "agent") throw redirect({ to: "/home" })
  },
  component: HostShell,
})
