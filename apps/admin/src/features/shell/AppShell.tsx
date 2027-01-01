import { useStore } from "@nanostores/react"
import { Outlet, useSearch } from "@tanstack/react-router"
import { useState } from "react"
import { SHEET_ROOM } from "../../components/FormSheet"
import { $channel } from "../../lib/channel"
import { AskBar } from "../builder/AskBar"
import { SideChatSlot } from "../builder/SideChatSlot"
import { GlobalSearch } from "./GlobalSearch"
import { MobileNav } from "./MobileNav"
import { NavProgress } from "./NavProgress"
import { PageAccess } from "./PageAccess"
import { PageContainer } from "./PageContainer"
import { PageHeader } from "./PageHeader"
import { SettingsNav, Sidebar, useInSettings } from "./Sidebar"
import { useHostBridge } from "./useHostBridge"
import { usePageMotion } from "./usePageMotion"

export function AppShell() {
  // Keyed by channel so page-local state (e.g. pagination cursors) starts fresh on a channel switch.
  const channel = useStore($channel)
  // Screens only render inside the host Admin tab, which shows store, channel and user menu.
  const embedded = useSearch({ from: "/_app" }).embedded === 1
  useHostBridge(embedded)
  const inSettings = useInSettings()
  const page = usePageMotion()
  const [searchOpen, setSearchOpen] = useState(false)
  const openSearch = () => setSearchOpen(true)
  return (
    <div className="isolate flex h-dvh overflow-hidden bg-sidebar">
      <NavProgress />
      <Sidebar foldable className="max-md:hidden" onSearch={openSearch} />
      {inSettings ? (
        <SettingsNav className="animate-in fade-in-0 slide-in-from-left-4 duration-200 ease-(--ease-emphasized) max-md:hidden motion-reduce:animate-none" />
      ) : null}
      <div id={SHEET_ROOM} className="group/room relative flex min-w-0 flex-1 md:my-1 md:me-1">
        <div className="relative flex min-w-0 flex-1 origin-top overflow-hidden bg-background transition-transform duration-500 ease-(--ease-emphasized) group-has-data-form-sheet/room:scale-97 motion-reduce:transition-none md:rounded-2xl">
          <main key={channel} className="relative min-w-0 flex-1 overflow-y-auto">
            <PageHeader embedded={embedded} menu={<MobileNav onSearch={openSearch} />} />
            <div ref={page} className="px-4 pt-2 pb-24">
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
          {embedded ? null : <AskBar />}
        </div>
      </div>
      {embedded ? null : <SideChatSlot />}
      <GlobalSearch open={searchOpen} onOpenChange={setSearchOpen} />
    </div>
  )
}
