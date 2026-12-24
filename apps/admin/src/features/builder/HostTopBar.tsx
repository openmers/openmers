import { Text } from "@openmers/ui"
import type { ReactNode } from "react"
import { m } from "../../paraglide/messages.js"
import { ChannelSelector } from "../shell/ChannelSelector"
import { UserMenu } from "../shell/UserMenu"

/** Host-wide bar; embedded admin screens hide their own because this one is always visible. */
export function HostTopBar({ children }: { children?: ReactNode }) {
  return (
    <header className="flex h-14 shrink-0 items-center justify-between gap-4 border-b px-4">
      <div className="flex items-center gap-3">
        {/* shortcut: no store name in the API yet; show it once store settings exist. */}
        <Text size="small" weight="plus">
          {m.openmers()}
        </Text>
        <ChannelSelector />
      </div>
      <div className="flex items-center gap-2">
        {children}
        <UserMenu />
      </div>
    </header>
  )
}
