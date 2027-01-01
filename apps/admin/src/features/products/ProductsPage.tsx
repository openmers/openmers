import {
  Alert,
  buttonVariants,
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
  useDataTable,
} from "@openmers/ui"
import { Package, Plus } from "@openmers/ui/icons"
import { keepPreviousData, useQuery } from "@tanstack/react-query"
import { Link } from "@tanstack/react-router"
import { useState } from "react"
import { ListViews } from "../../components/ListViews"
import { OptionIcon } from "../../components/OptionIcon"
import { rpc } from "../../lib/api"
import { toApiError } from "../../lib/apiError"
import { usePermissions } from "../../lib/permissions"
import { useCursorPages } from "../../lib/useCursorPages"
import { useListColumns } from "../../lib/useListColumns"
import { useRowLink } from "../../lib/useRowLink"
import { m } from "../../paraglide/messages.js"
import { ProductBulkDelete } from "./ProductBulkDelete"
import { ProductBulkEdit } from "./ProductBulkEdit"
import { ProductExportButton } from "./ProductExportButton"
import { ProductFieldFilters, readFieldFilters, useFieldFilters } from "./ProductFieldFilters"
import { ProductImportButton } from "./ProductImportButton"
import { ProductLabelFilters, type ProductLabels } from "./ProductLabelFilters"
import { type ProductRow, productColumns, productSelect } from "./productColumns"
import { type ProductStatus, statusLabel } from "./productFormState"

export const PRODUCTS_PAGE_SIZE = 20

const ALL = "all"

const selectableColumns = [productSelect, ...productColumns]

export function ProductsPage() {
  const pages = useCursorPages(PRODUCTS_PAGE_SIZE)
  const rowLink = useRowLink<ProductRow>((row) => ({
    to: "/products/$productId",
    params: { productId: row.publicId },
  }))
  const { can } = usePermissions()
  const [status, setStatus] = useState<ProductStatus | undefined>()
  const [labels, setLabels] = useState<ProductLabels>({})
  const fieldFilters = useFieldFilters()
  const { active, setConditions } = fieldFilters
  const [q, setQ] = useState("")
  const listColumns = useListColumns("products")
  const [selection, setSelection] = useState<DataTableRowSelectionState>({})
  const [bulkError, setBulkError] = useState<string | null>(null)
  const canDelete = can("products:delete")
  const canWrite = can("products:write")
  const canSelect = canDelete || canWrite
  const query = useQuery({
    ...rpc.admin.products.list.queryOptions({
      input: {
        cursor: pages.cursor,
        limit: PRODUCTS_PAGE_SIZE,
        status,
        q: q.trim() || undefined,
        ...labels,
        fields: active.length > 0 ? active : undefined,
      },
    }),
    placeholderData: keepPreviousData,
  })
  const rows = query.data?.items ?? []
  const selected = rows
    .filter((row) => selection[row.publicId])
    .map(({ publicId, version }) => ({ publicId, version }))
  const instance = useDataTable({
    data: rows,
    columns: canSelect ? selectableColumns : productColumns,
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
    rowSelection: canSelect
      ? { state: selection, onRowSelectionChange: setSelection, enableRowSelection: true }
      : undefined,
    columnVisibility: listColumns.columnVisibility,
    ...rowLink,
  })

  // An empty list offers it itself.
  const empty = query.data?.items.length === 0
  const create = canWrite ? (
    <>
      <ProductImportButton />
      <Link to="/products/new" className={buttonVariants({ size: "small", variant: "secondary" })}>
        <Plus aria-hidden />
        {m.new_product()}
      </Link>
    </>
  ) : null

  return (
    <DataTable instance={instance}>
      <DataTableToolbar className="flex-wrap gap-2">
        <Heading level="h2" className="me-auto">
          {m.products()}
        </Heading>
        <DataTableSearch className="w-64 min-w-0 max-w-full" placeholder={m.search_name_or_sku()} />
        <Select
          size="small"
          value={status ?? ALL}
          onValueChange={(value) => {
            setStatus(value === ALL ? undefined : (value as ProductStatus))
            pages.reset()
          }}
        >
          <SelectTrigger aria-label={m.status_filter()} className="w-44">
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value={ALL}>
              <OptionIcon of="all" />
              {m.all_statuses()}
            </SelectItem>
            {Object.entries(statusLabel).map(([value, label]) => (
              <SelectItem key={value} value={value}>
                <OptionIcon of={value} />
                {label}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
        <ProductLabelFilters
          value={labels}
          onChange={(next) => {
            setLabels(next)
            pages.reset()
          }}
        />
        <ProductFieldFilters
          {...fieldFilters}
          onChange={(next) => {
            setConditions(next)
            pages.reset()
          }}
        />
        <ListViews
          screen="products"
          instance={instance}
          columns={listColumns}
          filters={{
            q: q.trim(),
            status,
            ...labels,
            fields: active.length > 0 ? JSON.stringify(active) : undefined,
          }}
          onApply={({ q: text, status: wanted, vendor, productType, tag, fields }) => {
            setQ(text ?? "")
            setStatus(wanted as ProductStatus | undefined)
            setLabels({ vendor, productType, tag })
            setConditions(readFieldFilters(fields))
            pages.reset()
          }}
        />
        <ProductExportButton />
        {canWrite ? (
          <ProductBulkEdit
            items={selected}
            onDone={() => setSelection({})}
            onError={setBulkError}
          />
        ) : null}
        {canDelete ? (
          <ProductBulkDelete
            items={selected}
            onDone={() => setSelection({})}
            onError={setBulkError}
          />
        ) : null}
        {empty ? null : create}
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
          emptyState={{
            empty: {
              icon: Package,
              action: create,
              heading: m.no_products(),
              description: m.products_appear_here(),
            },
          }}
        />
      )}
      <DataTablePagination />
    </DataTable>
  )
}
