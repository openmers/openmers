import { Drawer, DrawerContent, DrawerTitle, DrawerTrigger, IconButton } from "@openmers/ui"
import { Menu } from "@openmers/ui/icons"
import { useLocation } from "@tanstack/react-router"
import { useEffect, useRef, useState } from "react"
import { m } from "../../paraglide/messages.js"
import { SettingsNav, Sidebar, useInSettings } from "./Sidebar"

const isSettingsPath = (path: string) => path.startsWith("/settings")

/** Menu button and slide-in navigation for screens too narrow for the fixed sidebar. */
export function MobileNav({ onSearch }: { onSearch: () => void }) {
  const [open, setOpen] = useState(false)
  const pathname = useLocation({ select: (location) => location.pathname })
  const inSettings = useInSettings()
  const last = useRef(pathname)

  // Moving between the main menu and Settings swaps the list, so the drawer stays open for it.
  useEffect(() => {
    const before = last.current
    last.current = pathname
    if (before !== pathname && isSettingsPath(before) === isSettingsPath(pathname)) setOpen(false)
  }, [pathname])

  return (
    <Drawer open={open} onOpenChange={setOpen}>
      <DrawerTrigger asChild>
        <IconButton
          type="button"
          variant="transparent"
          size="base"
          aria-label={m.open_menu()}
          className="shrink-0 md:hidden"
        >
          <Menu />
        </IconButton>
      </DrawerTrigger>
      <DrawerContent
        aria-describedby={undefined}
        side="left"
        className="w-72 overflow-hidden bg-sidebar md:hidden"
      >
        <DrawerTitle className="sr-only">{m.menu()}</DrawerTitle>
        {inSettings ? (
          <SettingsNav className="min-h-0 w-full flex-1" />
        ) : (
          <Sidebar
            className="min-h-0 w-full flex-1"
            onSearch={() => {
              setOpen(false)
              onSearch()
            }}
          />
        )}
      </DrawerContent>
    </Drawer>
  )
}
