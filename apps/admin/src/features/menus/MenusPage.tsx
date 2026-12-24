import { Alert, Button, Skeleton } from "@openmers/ui"
import { Menu } from "@openmers/ui/icons"
import { keepPreviousData, useQuery } from "@tanstack/react-query"
import { useState } from "react"
import { CursorPager } from "../../components/CursorPager"
import { LinkRow, LinkRows } from "../../components/LinkRows"
import { EmptyCard, SettingsPage } from "../../components/SettingsPage"
import { rpc } from "../../lib/api"
import { toApiError } from "../../lib/apiError"
import { usePermissions } from "../../lib/permissions"
import { useCursorPages } from "../../lib/useCursorPages"
import { m } from "../../paraglide/messages.js"
import { CreateMenuDialog } from "./CreateMenuDialog"
import { MenuItemsCount } from "./MenuItemsCount"

export const MENUS_PAGE_SIZE = 50

/** Settings → Menus: one row per navigation menu of the active channel. */
export function MenusPage() {
  const pages = useCursorPages(MENUS_PAGE_SIZE)
  const canWrite = usePermissions().can("pages:write")
  const [creating, setCreating] = useState(false)
  const query = useQuery({
    ...rpc.admin.menus.list.queryOptions({
      input: { cursor: pages.cursor, limit: MENUS_PAGE_SIZE },
    }),
    placeholderData: keepPreviousData,
  })

  return (
    <SettingsPage
      title={m.menus()}
      action={
        canWrite ? (
          <Button size="small" variant="secondary" onClick={() => setCreating(true)}>
            {m.new_menu()}
          </Button>
        ) : null
      }
    >
      {query.error ? (
        <Alert variant="error">{toApiError(query.error).message}</Alert>
      ) : !query.data ? (
        <Skeleton className="h-24" />
      ) : query.data.items.length === 0 ? (
        <EmptyCard>{m.navigation_menus_for_the_active_channel_appear_here()}</EmptyCard>
      ) : (
        <LinkRows label={m.menus()}>
          {query.data.items.map(({ publicId, handle, title }) => (
            <LinkRow
              key={publicId}
              link={{ to: "/settings/menus/$handle", params: { handle } }}
              icon={Menu}
              title={title || handle}
              hint={handle}
              end={<MenuItemsCount handle={handle} />}
            />
          ))}
        </LinkRows>
      )}
      <CursorPager pages={pages} nextCursor={query.data?.nextCursor} />
      {canWrite ? <CreateMenuDialog open={creating} onOpenChange={setCreating} /> : null}
    </SettingsPage>
  )
}
