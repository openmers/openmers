import {
  Alert,
  buttonVariants,
  createDataTableColumnHelper,
  DataTable,
  DataTablePagination,
  DataTableTable,
  DataTableToolbar,
  Heading,
  Text,
  useDataTable,
} from "@openmers/ui"
import { Plus, ScrollText } from "@openmers/ui/icons"
import { keepPreviousData, useQuery } from "@tanstack/react-query"
import { Link, useNavigate } from "@tanstack/react-router"
import { rpc } from "../../lib/api"
import { toApiError } from "../../lib/apiError"
import { formatDate } from "../../lib/format"
import { usePermissions } from "../../lib/permissions"
import { useCursorPages } from "../../lib/useCursorPages"
import { m } from "../../paraglide/messages.js"
import { type DraftOrderRow, statusLabels } from "./draftOrderForm"

const PAGE_SIZE = 20
const column = createDataTableColumnHelper<DraftOrderRow>()
const columns = [
  column.accessor("number", { header: m.draft() }),
  column.display({
    id: "customer",
    header: m.customer(),
    cell: ({ row }) => row.original.customer?.name ?? row.original.email ?? "—",
  }),
  column.accessor("status", {
    header: m.status(),
    cell: ({ row }) =>
      row.original.order
        ? m.ordered_2({ number: row.original.order.number })
        : statusLabels[row.original.status],
  }),
  column.accessor("units", { header: m.items() }),
  column.accessor("updatedAt", {
    header: m.changed(),
    cell: ({ row }) => formatDate(row.original.updatedAt),
  }),
]
const ABOUT = m.orders_you_prepare_for_a_customer_with_your()

/** Orders the shop prepares: agreed prices, free items and a payment link. */
export function DraftOrdersPage() {
  const navigate = useNavigate()
  const { can } = usePermissions()
  const pages = useCursorPages(PAGE_SIZE)
  const query = useQuery({
    ...rpc.admin.draftOrders.list.queryOptions({
      input: { cursor: pages.cursor, limit: PAGE_SIZE },
    }),
    placeholderData: keepPreviousData,
  })
  const instance = useDataTable({
    data: query.data?.items ?? [],
    columns,
    getRowId: (row) => row.id,
    isLoading: query.isPending,
    pagination: pages.pagination(query.data?.nextCursor),
    hasNextPage: Boolean(query.data?.nextCursor),
    onRowClick: (_event, row) =>
      navigate({ to: "/orders/drafts/$draftId", params: { draftId: row.id } }),
  })

  // An empty list offers it itself.
  const empty = query.data?.items.length === 0
  const create = can("orders:write") ? (
    <Link
      to="/orders/drafts/new"
      className={buttonVariants({ size: "small", variant: "secondary" })}
    >
      <Plus aria-hidden />
      {m.new_draft_order()}
    </Link>
  ) : null

  return (
    <DataTable instance={instance}>
      <DataTableToolbar className="flex-wrap justify-between gap-2">
        <div className="flex flex-col gap-1">
          <Heading level="h2">{m.draft_orders_2()}</Heading>
          <Text size="small" className="text-muted-foreground">
            {ABOUT}
          </Text>
        </div>
        {empty ? null : create}
      </DataTableToolbar>
      {query.error ? (
        <Alert variant="error" className="m-6">
          {toApiError(query.error).message}
        </Alert>
      ) : (
        <DataTableTable
          emptyState={{
            empty: {
              icon: ScrollText,
              action: create,
              heading: m.no_draft_orders_yet(),
              description: ABOUT,
            },
          }}
        />
      )}
      <DataTablePagination />
    </DataTable>
  )
}
