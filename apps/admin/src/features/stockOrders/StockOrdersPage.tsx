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
import { Plus, Truck } from "@openmers/ui/icons"
import { keepPreviousData, useQuery } from "@tanstack/react-query"
import { Link, useNavigate } from "@tanstack/react-router"
import { rpc } from "../../lib/api"
import { toApiError } from "../../lib/apiError"
import { formatDate } from "../../lib/format"
import { usePermissions } from "../../lib/permissions"
import { lower } from "../../lib/text"
import { useCursorPages } from "../../lib/useCursorPages"
import { m } from "../../paraglide/messages.js"
import { type StockOrderKind, type StockOrderRow, statusLabel, words } from "./stockOrderForm"

const PAGE_SIZE = 20
const column = createDataTableColumnHelper<StockOrderRow>()

const columnsOf = (kind: StockOrderKind) => [
  column.accessor("number", { header: m.number() }),
  column.accessor("from", {
    header: words[kind].from,
    cell: ({ row }) => row.original.from ?? "—",
  }),
  column.accessor("location", { header: m.to_location() }),
  column.accessor("status", {
    header: m.status(),
    cell: ({ row }) => statusLabel(kind, row.original),
  }),
  column.display({
    id: "units",
    header: m.received(),
    cell: ({ row }) => m.of({ done: row.original.done, units: row.original.units }),
  }),
  column.accessor("createdAt", {
    header: m.created(),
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

  // An empty list offers it itself.
  const empty = query.data?.items.length === 0
  const create = can("stock:write") ? (
    <Link
      to="/stock/orders/new"
      search={{ kind }}
      className={buttonVariants({ size: "small", variant: "secondary" })}
    >
      <Plus aria-hidden />
      {m.new_2({ one: text.one })}
    </Link>
  ) : null

  return (
    <DataTable instance={instance}>
      <DataTableToolbar className="flex-wrap justify-between gap-2">
        <div className="flex flex-col gap-1">
          <Heading level="h2">{text.title}</Heading>
          <Text size="small" className="text-muted-foreground">
            {text.about}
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
              icon: Truck,
              action: create,
              heading: m.no_yet_2({ title: lower(text.title) }),
              description: text.about,
            },
          }}
        />
      )}
      <DataTablePagination />
    </DataTable>
  )
}
