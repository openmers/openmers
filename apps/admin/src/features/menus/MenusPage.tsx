import {
  Alert,
  Button,
  createDataTableColumnHelper,
  DataTable,
  DataTablePagination,
  DataTableTable,
  DataTableToolbar,
  Heading,
  Text,
  useDataTable,
} from "@openmers/ui"
import { keepPreviousData, useQuery } from "@tanstack/react-query"
import { useNavigate } from "@tanstack/react-router"
import { useState } from "react"
import { rpc } from "../../lib/api"
import { toApiError } from "../../lib/apiError"
import { usePermissions } from "../../lib/permissions"
import { useCursorPages } from "../../lib/useCursorPages"
import { m } from "../../paraglide/messages.js"
import { CreateMenuDialog } from "./CreateMenuDialog"
import { DeleteMenuDialog } from "./DeleteMenuDialog"
import { MenuItemsCountCell } from "./MenuItemsCountCell"
import type { MenuListItem } from "./menuTypes"

export const MENUS_PAGE_SIZE = 50

const column = createDataTableColumnHelper<MenuListItem>()
const baseColumns = [
  column.accessor("handle", {
    header: m.handle(),
    cell: ({ row }) => (
      <Text size="small" className="font-mono">
        {row.original.handle}
      </Text>
    ),
  }),
  column.accessor("title", { header: m.title(), cell: ({ row }) => row.original.title || "—" }),
  column.display({
    id: "items",
    header: m.items(),
    cell: ({ row }) => <MenuItemsCountCell handle={row.original.handle} />,
  }),
]

const actionColumn = column.display({
  id: "actions",
  header: "",
  cell: ({ row }) => <DeleteMenuDialog menu={row.original} />,
})

/** Settings → Menus: one row per navigation menu of the active channel. */
export function MenusPage() {
  const pages = useCursorPages(MENUS_PAGE_SIZE)
  const navigate = useNavigate()
  const { can } = usePermissions()
  const canWrite = can("pages:write")
  const [creating, setCreating] = useState(false)
  const columns = canWrite ? [...baseColumns, actionColumn] : baseColumns
  const query = useQuery({
    ...rpc.admin.menus.list.queryOptions({
      input: { cursor: pages.cursor, limit: MENUS_PAGE_SIZE },
    }),
    placeholderData: keepPreviousData,
  })
  const instance = useDataTable({
    data: query.data?.items ?? [],
    columns,
    getRowId: (row) => row.publicId,
    isLoading: query.isPending,
    pagination: pages.pagination(query.data?.nextCursor),
    hasNextPage: Boolean(query.data?.nextCursor),
    onRowClick: (_event, row) =>
      void navigate({ to: "/settings/menus/$handle", params: { handle: row.handle } }),
  })

  return (
    <DataTable instance={instance}>
      <DataTableToolbar className="flex-wrap gap-2">
        <Heading level="h2">{m.menus()}</Heading>
        {canWrite ? (
          <Button
            size="small"
            variant="secondary"
            className="ms-auto"
            onClick={() => setCreating(true)}
          >
            {m.new_menu()}
          </Button>
        ) : null}
      </DataTableToolbar>
      {query.error ? (
        <Alert variant="error" className="m-6">
          {toApiError(query.error).message}
        </Alert>
      ) : (
        <DataTableTable
          emptyState={{
            empty: {
              heading: m.no_menus(),
              description: m.navigation_menus_for_the_active_channel_appear_here(),
            },
          }}
        />
      )}
      <DataTablePagination />
      {canWrite ? <CreateMenuDialog open={creating} onOpenChange={setCreating} /> : null}
    </DataTable>
  )
}
