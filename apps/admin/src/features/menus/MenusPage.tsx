import { Alert, buttonVariants, SkeletonCard } from "@openmers/ui"
import { Menu, Plus } from "@openmers/ui/icons"
import { keepPreviousData, useQuery } from "@tanstack/react-query"
import { Link } from "@tanstack/react-router"
import { CursorPager } from "../../components/CursorPager"
import { LinkRow, LinkRows } from "../../components/LinkRows"
import { EmptyCard, SettingsPage } from "../../components/SettingsPage"
import { rpc } from "../../lib/api"
import { toApiError } from "../../lib/apiError"
import { usePermissions } from "../../lib/permissions"
import { useCursorPages } from "../../lib/useCursorPages"
import { m } from "../../paraglide/messages.js"
import { MenuItemsCount } from "./MenuItemsCount"

export const MENUS_PAGE_SIZE = 50

/** Settings → Menus: one row per navigation menu of the active channel. */
export function MenusPage() {
  const pages = useCursorPages(MENUS_PAGE_SIZE)
  const canWrite = usePermissions().can("pages:write")
  const query = useQuery({
    ...rpc.admin.menus.list.queryOptions({
      input: { cursor: pages.cursor, limit: MENUS_PAGE_SIZE },
    }),
    placeholderData: keepPreviousData,
  })

  const create = canWrite ? (
    <Link
      to="/settings/menus/new"
      className={buttonVariants({ size: "small", variant: "secondary" })}
    >
      <Plus aria-hidden />
      {m.new_menu()}
    </Link>
  ) : null
  return (
    <SettingsPage title={m.menus()} action={query.data?.items.length === 0 ? null : create}>
      {query.error ? (
        <Alert variant="error">{toApiError(query.error).message}</Alert>
      ) : !query.data ? (
        <SkeletonCard className="h-24" />
      ) : query.data.items.length === 0 ? (
        <EmptyCard icon={Menu} title={m.no_menus_yet()} description={m.no_menus_hint()}>
          {create}
        </EmptyCard>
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
    </SettingsPage>
  )
}
