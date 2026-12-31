import { createFileRoute, retainSearchParams } from "@tanstack/react-router"
import { AppShell } from "../features/shell/AppShell"
import { ShellSkeleton } from "../features/shell/ShellSkeleton"
import { startFirstReads } from "../lib/firstReads"
import { requireSession } from "../lib/session"

// Admin screens render standalone by default, or embedded in the host's Admin tab with `?embedded=1`.
// Signed-out visits go to login.
export const Route = createFileRoute("/_app")({
  validateSearch: (search: Record<string, unknown>): { embedded?: 1 } =>
    search.embedded === 1 || search.embedded === "1" ? { embedded: 1 } : {},
  search: { middlewares: [retainSearchParams(["embedded"])] },
  beforeLoad: async ({ context, location }) => {
    const session = await requireSession(context.queryClient, location.href)
    startFirstReads(context.queryClient, session, location)
    return { session }
  },
  component: AppShell,
  pendingComponent: ShellSkeleton,
})
