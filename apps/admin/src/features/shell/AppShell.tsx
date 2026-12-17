import { useStore } from "@nanostores/react"
import { Outlet, useSearch } from "@tanstack/react-router"
import { $channel } from "../../lib/channel"
import { AdminModeSwitch } from "./AdminModeSwitch"
import { PageContainer } from "./PageContainer"
import { PageHeader } from "./PageHeader"
import { SettingsNav, Sidebar, useInSettings } from "./Sidebar"
import { useHostBridge } from "./useHostBridge"

export function AppShell() {
  // Keyed by channel so page-local state (e.g. pagination cursors) starts fresh on a channel switch.
  const channel = useStore($channel)
  // Screens only render inside the host Admin tab, which shows store, channel and user menu.
  const embedded = useSearch({ from: "/_app" }).embedded === 1
  useHostBridge(embedded)
  const inSettings = useInSettings()
  return (
    <div className="flex h-screen overflow-hidden bg-nav">
      <Sidebar />
      {inSettings ? <SettingsNav /> : null}
      <div className="my-1 mr-1 flex min-w-0 flex-1 overflow-hidden rounded-2xl bg-card">
        <main key={channel} className="min-w-0 flex-1 overflow-y-auto">
          <PageHeader embedded={embedded} />
          <div className="p-6">
            {inSettings ? (
              <PageContainer>
                <Outlet />
              </PageContainer>
            ) : (
              <div className="flex flex-col gap-4">
                <Outlet />
              </div>
            )}
          </div>
        </main>
      </div>
      <AdminModeSwitch mode="plain" embedded={embedded} />
    </div>
  )
}
