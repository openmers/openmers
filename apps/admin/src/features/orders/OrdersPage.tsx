import {
  Alert,
  Button,
  DataTable,
  DataTablePagination,
  type DataTableRowSelectionState,
  DataTableSearch,
  DataTableTable,
  DataTableToolbar,
  Heading,
  Input,
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
  toast,
  useDataTable,
} from "@openmers/ui"
import { keepPreviousData, useMutation, useQuery } from "@tanstack/react-query"
import { Link, useSearch } from "@tanstack/react-router"
import { useState } from "react"
import { ListViews } from "../../components/ListViews"
import { rpc } from "../../lib/api"
import { toApiError } from "../../lib/apiError"
import { usePermissions } from "../../lib/permissions"
import { printHtml } from "../../lib/printHtml"
import { meQuery } from "../../lib/session"
import { statusLabel } from "../../lib/statusLabel"
import { useCursorPages } from "../../lib/useCursorPages"
import { useListColumns } from "../../lib/useListColumns"
import { useRowLink } from "../../lib/useRowLink"
import { MethodMismatchesCard } from "./MethodMismatches"
import { type OrderBulkTagAction, OrderBulkTagDialog } from "./OrderBulkTagDialog"
import { OrderCreateDialog } from "./OrderCreateDialog"
import { type DayRange, OrderDateRange, rangeInput, storedDay } from "./OrderDateRange"
import { orderColumns } from "./orderColumns"
import { PendingTransfersCard } from "./PendingTransfersCard"

const PAGE_SIZE = 20
const MAX_BATCH = 50
const MAX_TAG_BATCH = 100
const ALL = "all"
type OrderFilter = (typeof STATES)[number]
const STATES = ["to_ship", "on_hold", "overdue", "placed", "completed", "cancelled"] as const

export function OrdersPage() {
  const rowLink = useRowLink<{ id: string }>((row) => ({
    to: "/orders/$orderId",
    params: { orderId: row.id },
  }))
  const pages = useCursorPages(PAGE_SIZE)
  const listColumns = useListColumns("orders")
  const [selection, setSelection] = useState<DataTableRowSelectionState>({})
  const selectedIds = Object.keys(selection)
  const refilter = () => {
    setSelection({})
    pages.reset()
  }
  const [q, setQ] = useState("")
  const [tag, setTag] = useState("")
  const [bulkAction, setBulkAction] = useState<OrderBulkTagAction | null>(null)
  const { status, customer } = useSearch({ from: "/_app/orders/" })
  const [state, setState] = useState<OrderFilter | undefined>(status)
  const [range, setRange] = useState<DayRange>({})
  const { can } = usePermissions()
  const { data: me } = useQuery(meQuery())
  const timezone = me?.timezone ?? "UTC"
  const query = useQuery({
    ...rpc.admin.orders.list.queryOptions({
      input: {
        cursor: pages.cursor,
        limit: PAGE_SIZE,
        customer,
        q: q.trim() || undefined,
        ...(state === "to_ship"
          ? { toShip: true }
          : state === "on_hold"
            ? { onHold: true }
            : state === "overdue"
              ? { overdue: true }
              : { state }),
        tag: tag.trim() || undefined,
        ...rangeInput(range, timezone),
      },
    }),
    placeholderData: keepPreviousData,
  })
  const printSlips = useMutation({
    mutationFn: (orderIds: string[]) => rpc.admin.documents.batch({ orderIds }),
    onSuccess: (document) => printHtml(document.html),
    onError: (error) => toast.error(toApiError(error).message),
  })
  const instance = useDataTable({
    data: query.data?.items ?? [],
    columns: orderColumns,
    getRowId: (row) => row.id,
    isLoading: query.isPending,
    pagination: pages.pagination(query.data?.nextCursor, () => setSelection({})),
    hasNextPage: Boolean(query.data?.nextCursor),
    search: {
      state: q,
      onSearchChange: (next) => {
        setQ(next)
        refilter()
      },
    },
    rowSelection: {
      state: selection,
      onRowSelectionChange: setSelection,
      enableRowSelection: true,
    },
    columnVisibility: listColumns.columnVisibility,
    ...rowLink,
  })
  const canPrint = selectedIds.length > 0 && selectedIds.length <= MAX_BATCH
  const canWrite = can("orders:write")
  const canTag = canWrite && selectedIds.length > 0 && selectedIds.length <= MAX_TAG_BATCH

  return (
    <div className="flex flex-col gap-6">
      <MethodMismatchesCard />
      <PendingTransfersCard />
      <DataTable instance={instance} className="rounded-lg bg-card shadow-elevation-card-rest">
        <DataTableToolbar className="flex-wrap gap-2">
          <Heading level="h2">{customer ? "Orders of one customer" : "Orders"}</Heading>
          {customer ? (
            <Link to="/orders" className="txt-compact-small hover:underline" onClick={refilter}>
              Show all orders
            </Link>
          ) : null}
          <Select
            size="small"
            value={state ?? ALL}
            onValueChange={(value) => {
              setState(value === ALL ? undefined : (value as OrderFilter))
              refilter()
            }}
          >
            <SelectTrigger aria-label="Status filter" className="ml-auto w-36">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value={ALL}>All statuses</SelectItem>
              {STATES.map((value) => (
                <SelectItem key={value} value={value}>
                  {statusLabel(value)}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
          <Input
            className="w-36"
            aria-label="Tag filter"
            maxLength={64}
            placeholder="Tag"
            value={tag}
            onChange={(event) => {
              setTag(event.target.value)
              refilter()
            }}
          />
          <OrderDateRange
            value={range}
            onChange={(next) => {
              setRange(next)
              refilter()
            }}
          />
          <DataTableSearch
            className="w-64"
            placeholder={
              can("customers:read_pii") ? "Search order number or email" : "Search order number"
            }
          />
          <ListViews
            screen="orders"
            instance={instance}
            columns={listColumns}
            filters={{
              q: q.trim(),
              state,
              tag: tag.trim(),
              from: range.from?.toString(),
              to: range.to?.toString(),
            }}
            onApply={(view) => {
              setQ(view.q ?? "")
              setState(view.state as OrderFilter | undefined)
              setTag(view.tag ?? "")
              setRange({ from: storedDay(view.from), to: storedDay(view.to) })
              refilter()
            }}
          />
          <Button
            type="button"
            size="small"
            disabled={!canPrint || printSlips.isPending}
            onClick={() => printSlips.mutate(selectedIds)}
          >
            Print packing slips{selectedIds.length > 0 ? ` (${selectedIds.length})` : ""}
          </Button>
          {canWrite ? (
            <>
              <Button
                type="button"
                size="small"
                variant="secondary"
                disabled={!canTag}
                onClick={() => setBulkAction("add")}
              >
                Add tag{selectedIds.length > 0 ? ` (${selectedIds.length})` : ""}
              </Button>
              <Button
                type="button"
                size="small"
                variant="secondary"
                disabled={!canTag}
                onClick={() => setBulkAction("remove")}
              >
                Remove tag
              </Button>
            </>
          ) : null}
          {canWrite ? <OrderCreateDialog /> : null}
        </DataTableToolbar>
        {query.error ? (
          <Alert variant="error" className="m-6">
            {toApiError(query.error).message}
          </Alert>
        ) : (
          <DataTableTable
            emptyState={{ empty: { heading: "No orders", description: "Orders appear here." } }}
          />
        )}
        <DataTablePagination />
      </DataTable>
      <OrderBulkTagDialog
        action={bulkAction}
        orderIds={selectedIds}
        onClose={() => setBulkAction(null)}
        onDone={() => setSelection({})}
      />
    </div>
  )
}
