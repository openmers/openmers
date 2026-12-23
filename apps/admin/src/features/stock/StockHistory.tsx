import {
  Alert,
  createDataTableColumnHelper,
  DataTable,
  DataTablePagination,
  DataTableTable,
  DataTableToolbar,
  formatDate,
  Heading,
  useDataTable,
} from "@openmers/ui"
import { keepPreviousData, useQuery } from "@tanstack/react-query"
import { Link } from "@tanstack/react-router"
import { useState } from "react"
import { ChoiceField } from "../../components/ChoiceField"
import { rpc } from "../../lib/api"
import { toApiError } from "../../lib/apiError"
import { useCursorPages } from "../../lib/useCursorPages"
import type { StockHistoryRow, StockLevel } from "./stockForm"
import { activityLabel } from "./stockReasons"

const PAGE_SIZE = 20
const ALL = "all"

const column = createDataTableColumnHelper<StockHistoryRow>()
const signed = (value: number) => (value > 0 ? `+${value}` : value === 0 ? "—" : String(value))

/** Every change of one variant's stock: what, why, by whom and for which order. */
export function StockHistory({
  variantPublicId,
  levels,
  nameOf,
}: {
  variantPublicId: string
  levels: StockLevel[]
  nameOf: (location: string) => string
}) {
  const pages = useCursorPages(PAGE_SIZE)
  const [location, setLocation] = useState(ALL)
  const query = useQuery({
    ...rpc.admin.stock.levels.history.queryOptions({
      input: {
        variantPublicId,
        locationPublicId: location === ALL ? undefined : location,
        cursor: pages.cursor,
        limit: PAGE_SIZE,
      },
    }),
    placeholderData: keepPreviousData,
  })
  const columns = [
    column.accessor("at", { header: "When", cell: ({ row }) => formatDate(row.original.at) }),
    column.display({
      id: "activity",
      header: "Activity",
      cell: ({ row }) => (
        <span className="flex flex-col">
          <span>
            {activityLabel(row.original)}
            {row.original.order ? (
              <>
                {" · "}
                <Link
                  to="/orders/$orderId"
                  params={{ orderId: row.original.order.publicId }}
                  className="hover:underline"
                >
                  {row.original.order.number}
                </Link>
              </>
            ) : null}
            {row.original.stockOrder ? (
              <>
                {" · "}
                <Link
                  to="/stock/orders/$stockOrderId"
                  params={{ stockOrderId: row.original.stockOrder.publicId }}
                  className="hover:underline"
                >
                  {row.original.stockOrder.number}
                </Link>
              </>
            ) : null}
          </span>
          {row.original.note ? <span className="text-fg-muted">{row.original.note}</span> : null}
        </span>
      ),
    }),
    column.display({
      id: "by",
      header: "By",
      cell: ({ row }) => row.original.actorName ?? "—",
    }),
    column.display({
      id: "location",
      header: "Location",
      cell: ({ row }) => nameOf(row.original.location),
    }),
    column.accessor("onHand", {
      header: "On hand",
      cell: ({ row }) => signed(row.original.onHand),
    }),
    column.accessor("reserved", {
      header: "Reserved",
      cell: ({ row }) => signed(row.original.reserved),
    }),
    column.accessor("unavailable", {
      header: "Held back",
      cell: ({ row }) => signed(row.original.unavailable),
    }),
  ]
  const instance = useDataTable({
    data: query.data?.items ?? [],
    columns,
    getRowId: (row) => row.id,
    isLoading: query.isPending,
    pagination: pages.pagination(query.data?.nextCursor),
    hasNextPage: Boolean(query.data?.nextCursor),
  })

  return (
    <DataTable instance={instance} className="rounded-lg bg-card shadow-elevation-card-rest">
      <DataTableToolbar className="flex-wrap items-end justify-between gap-2">
        <Heading level="h2">Stock history</Heading>
        {levels.length > 1 ? (
          <ChoiceField
            id="history-location"
            label="Show location"
            value={location}
            options={[
              { value: ALL, label: "All locations" },
              ...levels.map((item) => ({ value: item.location, label: nameOf(item.location) })),
            ]}
            disabled={false}
            onChange={(value) => {
              setLocation(value)
              pages.reset()
            }}
          />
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
              heading: "No changes yet",
              description: "Sales, returns, moves and manual changes appear here.",
            },
          }}
        />
      )}
      <DataTablePagination />
    </DataTable>
  )
}
