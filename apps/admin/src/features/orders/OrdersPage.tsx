import {
  Alert,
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
  useDataTable,
} from "@openmers/ui"
import { Inbox } from "@openmers/ui/icons"
import { keepPreviousData, useQuery } from "@tanstack/react-query"
import { Link, useSearch } from "@tanstack/react-router"
import { useState } from "react"
import { ListViews } from "../../components/ListViews"
import { OptionIcon } from "../../components/OptionIcon"
import { rpc } from "../../lib/api"
import { toApiError } from "../../lib/apiError"
import { usePermissions } from "../../lib/permissions"
import { meQuery } from "../../lib/session"
import { statusLabel } from "../../lib/statusLabel"
import { useCursorPages } from "../../lib/useCursorPages"
import { useListColumns } from "../../lib/useListColumns"
import { useRowLink } from "../../lib/useRowLink"
import { m } from "../../paraglide/messages.js"
import { MethodMismatchesCard } from "./MethodMismatches"
import { OrderBulkActions } from "./OrderBulkActions"
import { OrderCreateDialog } from "./OrderCreateDialog"
import { type DayRange, OrderDateRange, rangeInput, storedDay } from "./OrderDateRange"
import { orderColumns } from "./orderColumns"
import { PendingTransfersCard } from "./PendingTransfersCard"

const PAGE_SIZE = 20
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
  const refilter = () => {
    setSelection({})
    pages.reset()
  }
  const [q, setQ] = useState("")
  const [tag, setTag] = useState("")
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
  const canWrite = can("orders:write")
  // By the ticks, not the rows: a dialog stays open when a reload takes its orders off the list.
  const ticked = Object.values(selection).some(Boolean)

  return (
    <div className="flex flex-col gap-6">
      <MethodMismatchesCard />
      <PendingTransfersCard />
      <DataTable instance={instance}>
        <DataTableToolbar className="flex-wrap gap-2">
          <Heading level="h2">{customer ? m.orders_of_one_customer() : m.orders()}</Heading>
          {customer ? (
            <Link to="/orders" className="text-sm hover:underline" onClick={refilter}>
              {m.show_all_orders()}
            </Link>
          ) : null}
          {ticked ? (
            <OrderBulkActions
              orders={(query.data?.items ?? []).filter((order) => selection[order.id])}
              canWrite={canWrite}
              onDone={() => setSelection({})}
            />
          ) : (
            <>
              <Select
                size="small"
                value={state ?? ALL}
                onValueChange={(value) => {
                  setState(value === ALL ? undefined : (value as OrderFilter))
                  refilter()
                }}
              >
                <SelectTrigger aria-label={m.status_filter()} className="ms-auto w-44">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value={ALL}>
                    <OptionIcon of="all" />
                    {m.all_statuses()}
                  </SelectItem>
                  {STATES.map((value) => (
                    <SelectItem key={value} value={value}>
                      <OptionIcon of={value} />
                      {statusLabel(value)}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
              <Input
                className="w-36"
                aria-label={m.tag_filter()}
                maxLength={64}
                placeholder={m.tag()}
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
                  can("customers:read_pii")
                    ? m.search_order_number_or_email()
                    : m.search_order_number()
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
              {canWrite ? <OrderCreateDialog /> : null}
            </>
          )}
        </DataTableToolbar>
        {query.error ? (
          <Alert variant="error" className="m-6">
            {toApiError(query.error).message}
          </Alert>
        ) : (
          <DataTableTable
            emptyState={{
              empty: { icon: Inbox, heading: m.no_orders(), description: m.orders_appear_here() },
            }}
          />
        )}
        <DataTablePagination />
      </DataTable>
    </div>
  )
}
