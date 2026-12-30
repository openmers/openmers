import { useStore } from "@nanostores/react"
import { Outlet, useSearch } from "@tanstack/react-router"
import { useState } from "react"
import { $channel } from "../../lib/channel"
import { AdminModeSwitch } from "./AdminModeSwitch"
import { GlobalSearch } from "./GlobalSearch"
import { MobileNav } from "./MobileNav"
import { PageAccess } from "./PageAccess"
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
  const [searchOpen, setSearchOpen] = useState(false)
  const openSearch = () => setSearchOpen(true)
  return (
    <div className="isolate flex h-dvh overflow-hidden bg-sidebar">
      <Sidebar foldable className="max-md:hidden" onSearch={openSearch} />
      {inSettings ? <SettingsNav className="max-md:hidden" /> : null}
      <div className="flex min-w-0 flex-1 overflow-hidden bg-background md:my-1 md:me-1 md:rounded-2xl">
        <main key={channel} className="relative min-w-0 flex-1 overflow-y-auto">
          <PageHeader embedded={embedded} menu={<MobileNav onSearch={openSearch} />} />
          <div className="px-4 pt-2 pb-20">
            {inSettings ? (
              <PageContainer>
                <PageAccess>
                  <Outlet />
                </PageAccess>
              </PageContainer>
            ) : (
              <div className="flex flex-col gap-4">
                <PageAccess>
                  <Outlet />
                </PageAccess>
              </div>
            )}
          </div>
        </main>
      </div>
      <GlobalSearch open={searchOpen} onOpenChange={setSearchOpen} />
      <AdminModeSwitch mode="plain" embedded={embedded} />
    </div>
  )
}
