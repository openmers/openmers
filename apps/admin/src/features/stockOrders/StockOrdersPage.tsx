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
import { type StockOrderKind, type StockOrderRow, statusLabel, words } from "./stockOrderForm"

const PAGE_SIZE = 20
const column = createDataTableColumnHelper<StockOrderRow>()

const columnsOf = (kind: StockOrderKind) => [
  column.accessor("number", { header: "Number" }),
  column.accessor("from", {
    header: words[kind].from,
    cell: ({ row }) => row.original.from ?? "—",
  }),
  column.accessor("location", { header: "To" }),
  column.accessor("status", {
    header: "Status",
    cell: ({ row }) => statusLabel(kind, row.original),
  }),
  column.display({
    id: "units",
    header: "Received",
    cell: ({ row }) => `${row.original.done} of ${row.original.units}`,
  }),
  column.accessor("createdAt", {
    header: "Created",
    cell: ({ row }) => formatDate(row.original.createdAt),
  }),
]
const columns = { transfer: columnsOf("transfer"), purchase: columnsOf("purchase") }

/** Transfers between locations, or purchase orders to suppliers. */
export function StockOrdersPage({ kind }: { kind: StockOrderKind }) {
  const navigate = useNavigate()
  const { can } = usePermissions()
  const pages = useCursorPages(PAGE_SIZE)
  const text = words[kind]
  const query = useQuery({
    ...rpc.admin.stockOrders.list.queryOptions({
      input: { kind, cursor: pages.cursor, limit: PAGE_SIZE },
    }),
    placeholderData: keepPreviousData,
  })
  const instance = useDataTable({
    data: query.data?.items ?? [],
    columns: columns[kind],
    getRowId: (row) => row.id,
    isLoading: query.isPending,
    pagination: pages.pagination(query.data?.nextCursor),
    hasNextPage: Boolean(query.data?.nextCursor),
    onRowClick: (_event, row) =>
      navigate({ to: "/stock/orders/$stockOrderId", params: { stockOrderId: row.id } }),
  })

  return (
    <DataTable instance={instance} className="rounded-lg bg-card shadow-elevation-card-rest">
      <DataTableToolbar className="flex-wrap justify-between gap-2">
        <div className="flex flex-col gap-1">
          <Heading level="h2">{text.title}</Heading>
          <Text size="small" className="text-fg-muted">
            {text.about}
          </Text>
        </div>
        {can("stock:write") ? (
          <Button
            size="small"
            variant="secondary"
            onClick={() => navigate({ to: "/stock/orders/new", search: { kind } })}
          >
            New {text.one}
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
            empty: { heading: `No ${text.title.toLowerCase()} yet`, description: text.about },
          }}
        />
      )}
      <DataTablePagination />
    </DataTable>
  )
}
