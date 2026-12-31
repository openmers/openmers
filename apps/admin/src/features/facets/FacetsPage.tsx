import {
  Alert,
  Badge,
  buttonVariants,
  Container,
  createDataTableColumnHelper,
  DataTable,
  DataTablePagination,
  DataTableSearch,
  DataTableTable,
  DataTableToolbar,
  Text,
  useDataTable,
} from "@openmers/ui"
import { ListFilter, Plus } from "@openmers/ui/icons"
import { keepPreviousData, useQuery } from "@tanstack/react-query"
import { Link, useNavigate } from "@tanstack/react-router"
import { useState } from "react"
import { SettingsPage } from "../../components/SettingsPage"
import { rpc } from "../../lib/api"
import { toApiError } from "../../lib/apiError"
import { usePermissions } from "../../lib/permissions"
import { useCursorPages } from "../../lib/useCursorPages"
import { m } from "../../paraglide/messages.js"
import type { FacetListItem } from "./facetsForm"

export const FACETS_PAGE_SIZE = 20

const column = createDataTableColumnHelper<FacetListItem>()
const columns = [
  column.accessor("code", { header: m.code() }),
  column.accessor("private", {
    header: m.visibility(),
    cell: ({ row }) =>
      row.original.private ? (
        <Badge>{m.private()}</Badge>
      ) : (
        <Text size="small" className="text-muted-foreground">
          {m.public()}
        </Text>
      ),
  }),
]

/** Facets of the active channel plus unassigned ones; cursor paginated like the other lists. */
export function FacetsPage() {
  const pages = useCursorPages(FACETS_PAGE_SIZE)
  const navigate = useNavigate()
  const { can } = usePermissions()
  const [q, setQ] = useState("")
  const query = useQuery({
    ...rpc.admin.facets.list.queryOptions({
      input: { cursor: pages.cursor, limit: FACETS_PAGE_SIZE, q: q.trim() || undefined },
    }),
    placeholderData: keepPreviousData,
  })
  const instance = useDataTable({
    data: query.data?.items ?? [],
    columns,
    getRowId: (row) => row.code,
    isLoading: query.isPending,
    pagination: pages.pagination(query.data?.nextCursor),
    hasNextPage: Boolean(query.data?.nextCursor),
    search: {
      state: q,
      onSearchChange: (next) => {
        setQ(next)
        pages.reset()
      },
    },
    onRowClick: (_event, row) =>
      void navigate({
        to: "/settings/facets/$facetCode",
        params: { facetCode: row.code },
      }),
  })

  // An empty list offers it itself.
  const empty = query.data?.items.length === 0
  const create = can("products:write") ? (
    <Link
      to="/settings/facets/new"
      className={buttonVariants({ size: "small", variant: "secondary" })}
    >
      <Plus aria-hidden />
      {m.new_facet()}
    </Link>
  ) : null

  return (
    <SettingsPage title={m.facets()}>
      <Container>
        <DataTable instance={instance}>
          <DataTableToolbar className="flex-wrap gap-2">
            <DataTableSearch
              className="w-64 min-w-0 max-w-full"
              placeholder={m.search_name_or_code()}
            />
            {empty ? null : create}
          </DataTableToolbar>
          {query.error ? (
            <Alert variant="error">{toApiError(query.error).message}</Alert>
          ) : (
            <DataTableTable
              emptyState={{
                empty: {
                  icon: ListFilter,
                  action: create,
                  heading: m.no_facets(),
                  description: m.facets_for_the_active_channel_appear_here(),
                },
              }}
            />
          )}
          <DataTablePagination />
        </DataTable>
      </Container>
    </SettingsPage>
  )
}
