import {
  Button,
  ResizableSplit,
  Tabs,
  TabsContent,
  TabsList,
  TabsTrigger,
  Text,
} from "@openmers/ui"
import { Code, LayoutDashboard, type LucideIcon, Store } from "@openmers/ui/icons"
import { useNavigate, useSearch } from "@tanstack/react-router"
import { useState } from "react"
import type { StoreElement } from "../../lib/hostBridge"
import { m } from "../../paraglide/messages.js"
import { AdminModeSwitch } from "../shell/AdminModeSwitch"
import { type AdminPage, AdminTab } from "./AdminTab"
import { ChatPanel } from "./ChatPanel"
import { HostTopBar } from "./HostTopBar"
import { DEFAULT_ADMIN_PATH, WORKSPACE_TABS, type WorkspaceTab } from "./hostSearch"
import { StoreTab } from "./StoreTab"

const tabLabels: Record<WorkspaceTab, string> = {
  store: m.store(),
  admin: m.admin(),
  code: m.tab_code(),
}
const tabIcons: Record<WorkspaceTab, LucideIcon> = {
  store: Store,
  admin: LayoutDashboard,
  code: Code,
}

// Inactive tabs stay mounted (hidden) so switching tabs keeps each iframe's page and state.
const panelClass = "flex min-h-0 flex-1 flex-col data-[state=inactive]:hidden"

/** The admin's single entry: chat on the left, Store / Admin / Code workspace on the right. */
export function HostShell({ sessionId }: { sessionId?: string }) {
  const search = useSearch({ from: "/_host" })
  const navigate = useNavigate()
  const tab = search.tab ?? "store"
  const [narrowPane, setNarrowPane] = useState<"start" | "end">("start")
  const [adminPage, setAdminPage] = useState<AdminPage>()
  const [storeElement, setStoreElement] = useState<StoreElement>()

  function selectTab(value: string) {
    const next = WORKSPACE_TABS.find((item) => item === value)
    if (next) void navigate({ to: ".", search: (prev) => ({ ...prev, tab: next }), replace: true })
  }

  const workspace = (
    <Tabs value={tab} onValueChange={selectTab} className="flex min-h-0 flex-1 flex-col">
      <TabsList aria-label={m.workspace()} className="mx-3 mt-2">
        {WORKSPACE_TABS.map((item) => {
          const Icon = tabIcons[item]
          return (
            <TabsTrigger key={item} value={item} className="gap-1.5">
              <Icon aria-hidden className="size-4" />
              {tabLabels[item]}
            </TabsTrigger>
          )
        })}
      </TabsList>
      <TabsContent value="store" forceMount className={panelClass}>
        <StoreTab onElement={setStoreElement} />
      </TabsContent>
      <TabsContent value="admin" forceMount className={panelClass}>
        <AdminTab
          initialPath={search.path ?? DEFAULT_ADMIN_PATH}
          active={tab === "admin"}
          onActivate={() => {
            selectTab("admin")
            setNarrowPane("end")
          }}
          onPage={setAdminPage}
        />
      </TabsContent>
      <TabsContent value="code" className={panelClass}>
        <div className="flex flex-1 items-center justify-center p-6">
          <Text size="small" className="text-muted-foreground">
            {m.connect_a_theme_repository_to_browse_and_edit()}
          </Text>
        </div>
      </TabsContent>
    </Tabs>
  )

  return (
    <div className="isolate flex h-dvh flex-col bg-background">
      <HostTopBar>
        <Button
          type="button"
          size="small"
          variant="secondary"
          className="md:hidden"
          onClick={() => setNarrowPane(narrowPane === "start" ? "end" : "start")}
        >
          {narrowPane === "start" ? m.show_store() : m.show_chat()}
        </Button>
      </HostTopBar>
      <ResizableSplit
        className="flex-1"
        defaultSize={35}
        handleLabel={m.resize_chat_and_workspace()}
        narrowPane={narrowPane}
        start={
          <ChatPanel
            sessionId={sessionId}
            page={adminPage}
            element={storeElement}
            onDismissElement={() => setStoreElement(undefined)}
          />
        }
        end={workspace}
      />
      <AdminModeSwitch mode="agent" />
    </div>
  )
}
