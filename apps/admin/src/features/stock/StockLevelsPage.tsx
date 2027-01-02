import {
  Alert,
  buttonVariants,
  Checkbox,
  createDataTableColumnHelper,
  DataTable,
  DataTablePagination,
  DataTableTable,
  DataTableToolbar,
  Heading,
  Input,
  Label,
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
  useDataTable,
} from "@openmers/ui"
import { Warehouse } from "@openmers/ui/icons"
import { keepPreviousData, useQuery } from "@tanstack/react-query"
import { Link, useNavigate } from "@tanstack/react-router"
import { useState } from "react"
import { ListViews } from "../../components/ListViews"
import { rpc } from "../../lib/api"
import { toApiError } from "../../lib/apiError"
import { usePermissions } from "../../lib/permissions"
import { useCursorPages } from "../../lib/useCursorPages"
import { useListColumns } from "../../lib/useListColumns"
import { m } from "../../paraglide/messages.js"
import { type StockListRow, stockName } from "./stockForm"

const PAGE_SIZE = 20
const ALL = "all"

const column = createDataTableColumnHelper<StockListRow>()
const columns = [
  column.accessor("productName", {
    header: m.product(),
    cell: ({ row }) => stockName(row.original),
  }),
  column.accessor("sku", { header: m.sku() }),
  column.accessor("onHand", { header: m.on_hand() }),
  column.accessor("reserved", { header: m.reserved() }),
  column.accessor("unavailable", { header: m.held_back() }),
  column.accessor("available", { header: m.available() }),
]

/** Channel stock per variant; a row opens the variant's per-warehouse stock. */
export function StockLevelsPage() {
  const navigate = useNavigate()
  const { can } = usePermissions()
  const pages = useCursorPages(PAGE_SIZE)
  const listColumns = useListColumns("stock")
  const [q, setQ] = useState("")
  const [lowOnly, setLowOnly] = useState(false)
  const [location, setLocation] = useState(ALL)
  const places = useQuery(rpc.admin.stock.locations.list.queryOptions({ input: {} })).data ?? []
  const query = useQuery({
    ...rpc.admin.stock.levels.list.queryOptions({
      input: {
        cursor: pages.cursor,
        limit: PAGE_SIZE,
        q: q.trim() || undefined,
        lowOnly: lowOnly || undefined,
        locationPublicId: location === ALL ? undefined : location,
      },
    }),
    placeholderData: keepPreviousData,
  })
  const instance = useDataTable({
    data: query.data?.items ?? [],
    columns,
    getRowId: (row) => row.variantId,
    isLoading: query.isPending,
    pagination: pages.pagination(query.data?.nextCursor),
    hasNextPage: Boolean(query.data?.nextCursor),
    columnVisibility: listColumns.columnVisibility,
    onRowClick: (_event, row) =>
      navigate({
        to: "/settings/stock/$variantPublicId",
        params: { variantPublicId: row.variantId },
      }),
  })

  return (
    <DataTable instance={instance}>
      <DataTableToolbar className="flex-wrap gap-2">
        <Heading level="h2">{m.stock()}</Heading>
        {places.length > 1 ? (
          <Select
            value={location}
            onValueChange={(value) => {
              setLocation(value)
              pages.reset()
            }}
          >
            <SelectTrigger aria-label={m.location()} className="w-48">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value={ALL}>{m.all_locations()}</SelectItem>
              {places.map((place) => (
                <SelectItem key={place.publicId} value={place.publicId}>
                  {place.name}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        ) : null}
        <div className="ms-auto flex items-center gap-2">
          <Checkbox
            id="lowOnly"
            checked={lowOnly}
            onCheckedChange={(checked) => {
              setLowOnly(checked === true)
              pages.reset()
            }}
          />
          <Label htmlFor="lowOnly">{m.low_stock_only()}</Label>
        </div>
        <ListViews
          screen="stock"
          instance={instance}
          columns={listColumns}
          filters={{
            q: q.trim(),
            low: lowOnly ? "yes" : undefined,
            location: location === ALL ? undefined : location,
          }}
          onApply={(view) => {
            setQ(view.q ?? "")
            setLowOnly(view.low === "yes")
            setLocation(view.location ?? ALL)
            pages.reset()
          }}
        />
        {can("stock:write") ? (
          <Link
            to="/stock/count"
            className={buttonVariants({ size: "small", variant: "secondary" })}
          >
            {m.count_stock()}
          </Link>
        ) : null}
        <Input
          type="search"
          maxLength={100}
          size="small"
          value={q}
          placeholder={m.search_sku_barcode_or_product()}
          aria-label={m.search_stock()}
          className="w-64"
          onChange={(event) => {
            setQ(event.currentTarget.value)
            pages.reset()
          }}
        />
      </DataTableToolbar>
      {query.error ? (
        <Alert variant="error" className="m-6">
          {toApiError(query.error).message}
        </Alert>
      ) : (
        <DataTableTable
          emptyState={{
            empty: {
              icon: Warehouse,
              heading: m.no_stock(),
              description: m.variants_with_stock_in_this_channels_warehouses_appear(),
            },
          }}
        />
      )}
      <DataTablePagination />
    </DataTable>
  )
}
