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
import { rpc } from "../../lib/api"
import { toApiError } from "../../lib/apiError"
import { formatDate } from "../../lib/format"
import { usePermissions } from "../../lib/permissions"
import { useCursorPages } from "../../lib/useCursorPages"
import { type DraftOrderRow, statusLabels } from "./draftOrderForm"

const PAGE_SIZE = 20
const column = createDataTableColumnHelper<DraftOrderRow>()
const columns = [
  column.accessor("number", { header: "Draft" }),
  column.display({
    id: "customer",
    header: "Customer",
    cell: ({ row }) => row.original.customer?.name ?? row.original.email ?? "—",
  }),
  column.accessor("status", {
    header: "Status",
    cell: ({ row }) =>
      row.original.order
        ? `Ordered · ${row.original.order.number}`
        : statusLabels[row.original.status],
  }),
  column.accessor("units", { header: "Items" }),
  column.accessor("updatedAt", {
    header: "Changed",
    cell: ({ row }) => formatDate(row.original.updatedAt),
  }),
]
const ABOUT = "Orders you prepare for a customer, with your own prices. They pay by link."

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

  return (
    <DataTable instance={instance} className="rounded-lg bg-card shadow-elevation-card-rest">
      <DataTableToolbar className="flex-wrap justify-between gap-2">
        <div className="flex flex-col gap-1">
          <Heading level="h2">Draft orders</Heading>
          <Text size="small" className="text-fg-muted">
            {ABOUT}
          </Text>
        </div>
        {can("orders:write") ? (
          <Button
            size="small"
            variant="secondary"
            onClick={() => navigate({ to: "/orders/drafts/new" })}
          >
            New draft order
          </Button>
        ) : null}
      </DataTableToolbar>
      {query.error ? (
        <Alert variant="error" className="m-6">
          {toApiError(query.error).message}
        </Alert>
      ) : (
        <DataTableTable
          emptyState={{ empty: { heading: "No draft orders yet", description: ABOUT } }}
        />
      )}
      <DataTablePagination />
    </DataTable>
  )
}
