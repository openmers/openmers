import {
  Alert,
  Badge,
  Button,
  createDataTableColumnHelper,
  DataTable,
  DataTablePagination,
  type DataTableRowSelectionState,
  DataTableSearch,
  DataTableTable,
  DataTableToolbar,
  Heading,
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
  StatusBadge,
  useDataTable,
} from "@openmers/ui"
import { keepPreviousData, useQuery } from "@tanstack/react-query"
import { useNavigate } from "@tanstack/react-router"
import { useState } from "react"
import { rpc } from "../../lib/api"
import { toApiError } from "../../lib/apiError"
import { formatDate, formatMoney } from "../../lib/format"
import { usePermissions } from "../../lib/permissions"
import { useCursorPages } from "../../lib/useCursorPages"
import { useRowLink } from "../../lib/useRowLink"
import { ProductBulkDelete } from "./ProductBulkDelete"
import { ProductExportButton } from "./ProductExportButton"
import { ProductImportButton } from "./ProductImportButton"
import { type ProductStatus, statusColor, statusLabel } from "./productFormState"

export const PRODUCTS_PAGE_SIZE = 20

type Row = {
  publicId: string
  version: number
  name: string
  slug: string
  status: ProductStatus
  updatedAt: number
  hasUnpricedVariant?: boolean
  thumbnailUrl?: string | null
  price?: { min: number; max: number; currency: string } | null
  variantCount?: number
  available?: number | null
}

function priceText({ price }: Row): string {
  if (!price) return ""
  const low = formatMoney(price.min, price.currency)
  return price.min === price.max ? low : `${low} – ${formatMoney(price.max, price.currency)}`
}

function stockText({ available, variantCount = 1 }: Row): string {
  if (available === undefined) return ""
  if (available === null) return "Not tracked"
  return variantCount > 1
    ? `${available} in stock for ${variantCount} variants`
    : `${available} in stock`
}

const ALL = "all"

const column = createDataTableColumnHelper<Row>()
const columns = [
  column.display({
    id: "thumbnail",
    header: "Image",
    cell: ({ row }) => (
      <div className="size-10 overflow-hidden rounded-md border border-border bg-muted">
        {row.original.thumbnailUrl ? (
          <img
            src={row.original.thumbnailUrl}
            alt=""
            loading="lazy"
            className="size-full object-cover"
          />
        ) : null}
      </div>
    ),
  }),
  column.accessor("name", { header: "Name" }),
  column.accessor("slug", { header: "Slug" }),
  column.accessor("status", {
    header: "Status",
    cell: ({ row }) => (
      <StatusBadge color={statusColor[row.original.status]}>
        {statusLabel[row.original.status]}
      </StatusBadge>
    ),
  }),
  column.display({
    id: "stock",
    header: "Stock",
    cell: ({ row }) => (
      <span className={(row.original.available ?? 1) <= 0 ? "text-fg-error" : undefined}>
        {stockText(row.original)}
      </span>
    ),
  }),
  column.display({
    id: "price",
    header: "Price",
    cell: ({ row }) => (
      <span className="flex items-center gap-2 whitespace-nowrap">
        {priceText(row.original)}
        {row.original.hasUnpricedVariant ? (
          <Badge color="orange" size="2xsmall">
            No price
          </Badge>
        ) : null}
      </span>
    ),
  }),
  column.accessor("updatedAt", {
    header: "Updated",
    cell: ({ row }) => formatDate(row.original.updatedAt),
  }),
]
const selectableColumns = [column.select(), ...columns]

export function ProductsPage() {
  const pages = useCursorPages(PRODUCTS_PAGE_SIZE)
  const navigate = useNavigate()
  const rowLink = useRowLink<Row>((row) => ({
    to: "/products/$productId",
    params: { productId: row.publicId },
  }))
  const { can } = usePermissions()
  const [status, setStatus] = useState<ProductStatus | undefined>()
  const [q, setQ] = useState("")
  const [selection, setSelection] = useState<DataTableRowSelectionState>({})
  const [bulkError, setBulkError] = useState<string | null>(null)
  const canDelete = can("products:delete")
  const query = useQuery({
    ...rpc.admin.products.list.queryOptions({
      input: { cursor: pages.cursor, limit: PRODUCTS_PAGE_SIZE, status, q: q.trim() || undefined },
    }),
    placeholderData: keepPreviousData,
  })
  const rows = query.data?.items ?? []
  const selected = rows
    .filter((row) => selection[row.publicId])
    .map(({ publicId, version }) => ({ publicId, version }))
  const instance = useDataTable({
    data: rows,
    columns: canDelete ? selectableColumns : columns,
    getRowId: (row) => row.publicId,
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
    rowSelection: canDelete
      ? { state: selection, onRowSelectionChange: setSelection, enableRowSelection: true }
      : undefined,
    ...rowLink,
  })

  return (
    <DataTable instance={instance} className="rounded-lg bg-card shadow-elevation-card-rest">
      <DataTableToolbar className="flex-wrap gap-2">
        <Heading level="h2" className="mr-auto">
          Products
        </Heading>
        <DataTableSearch className="w-64 min-w-0 max-w-full" placeholder="Search name or SKU" />
        <Select
          size="small"
          value={status ?? ALL}
          onValueChange={(value) => {
            setStatus(value === ALL ? undefined : (value as ProductStatus))
            pages.reset()
          }}
        >
          <SelectTrigger aria-label="Status filter" className="w-36">
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value={ALL}>All statuses</SelectItem>
            {Object.entries(statusLabel).map(([value, label]) => (
              <SelectItem key={value} value={value}>
                {label}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
        <ProductExportButton />
        {canDelete ? (
          <ProductBulkDelete
            items={selected}
            onDone={() => setSelection({})}
            onError={setBulkError}
          />
        ) : null}
        {can("products:write") ? (
          <>
            <ProductImportButton />
            <Button
              size="small"
              variant="secondary"
              onClick={() => navigate({ to: "/products/new" })}
            >
              New product
            </Button>
          </>
        ) : null}
      </DataTableToolbar>
      {bulkError ? (
        <Alert variant="error" className="mx-6 mb-4">
          {bulkError}
        </Alert>
      ) : null}
      {query.error ? (
        <Alert variant="error" className="m-6">
          {toApiError(query.error).message}
        </Alert>
      ) : (
        <DataTableTable
          emptyState={{ empty: { heading: "No products", description: "Products appear here." } }}
        />
      )}
      <DataTablePagination />
    </DataTable>
  )
}
