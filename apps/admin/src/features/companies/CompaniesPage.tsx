import {
  Alert,
  createDataTableColumnHelper,
  DataTable,
  DataTablePagination,
  DataTableSearch,
  DataTableTable,
  DataTableToolbar,
  Heading,
  Money,
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
  StatusBadge,
  useDataTable,
} from "@openmers/ui"
import { Building2 } from "@openmers/ui/icons"
import { keepPreviousData, useQuery } from "@tanstack/react-query"
import { useNavigate } from "@tanstack/react-router"
import { useState } from "react"
import { OptionIcon } from "../../components/OptionIcon"
import { rpc } from "../../lib/api"
import { toApiError } from "../../lib/apiError"
import { formatDate } from "../../lib/format"
import { usePermissions } from "../../lib/permissions"
import { useCursorPages } from "../../lib/useCursorPages"
import { useListSort } from "../../lib/useListSort"
import { m } from "../../paraglide/messages.js"
import { CompanyCreateDialog } from "./CompanyCreateDialog"
import {
  type CompanyRow,
  type CompanyStatus,
  companyStatusColor,
  companyStatuses,
  companyStatusLabel,
} from "./companiesForm"

const PAGE_SIZE = 20
const ALL = "all"

const column = createDataTableColumnHelper<CompanyRow>()
const columns = [
  column.accessor("name", { header: m.company() }),
  column.accessor("taxId", {
    header: m.tax_id(),
    cell: ({ row }) => row.original.taxId ?? "—",
  }),
  column.accessor("contact", {
    header: m.main_contact(),
    cell: ({ row }) => row.original.contact?.name ?? row.original.contact?.email ?? "—",
  }),
  column.accessor("status", {
    header: m.status(),
    cell: ({ row }) => (
      <StatusBadge color={companyStatusColor[row.original.status]}>
        {companyStatusLabel[row.original.status]}
      </StatusBadge>
    ),
  }),
  column.accessor("paymentTermsDays", {
    header: m.payment_terms(),
    cell: ({ row }) =>
      row.original.paymentTermsDays === null
        ? "—"
        : m.days({ paymentTermsDays: row.original.paymentTermsDays }),
  }),
  column.accessor("orderCount", { header: m.orders(), enableSorting: true }),
  column.accessor("sales", {
    header: m.order_totals(),
    cell: ({ row }) =>
      row.original.sales.length === 0
        ? "—"
        : row.original.sales.map(({ currency, amount }) => (
            <div key={currency}>
              <Money amount={amount} currency={currency} />
            </div>
          )),
  }),
  column.accessor("createdAt", {
    header: m.created(),
    enableSorting: true,
    cell: ({ row }) => formatDate(row.original.createdAt),
  }),
]

export function CompaniesPage() {
  const navigate = useNavigate()
  const pages = useCursorPages(PAGE_SIZE)
  const sort = useListSort({ createdAt: "created", orderCount: "orders" }, pages.reset)
  const { canGlobal } = usePermissions()
  const [q, setQ] = useState("")
  const [status, setStatus] = useState<CompanyStatus | undefined>()
  const query = useQuery({
    ...rpc.admin.companies.list.queryOptions({
      input: {
        cursor: pages.cursor,
        limit: PAGE_SIZE,
        q: q.trim() || undefined,
        status,
        ...sort.input,
      },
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
    sorting: sort.sorting,
    search: {
      state: q,
      onSearchChange: (next) => {
        setQ(next)
        pages.reset()
      },
    },
    onRowClick: (_event, row) =>
      void navigate({ to: "/companies/$companyId", params: { companyId: row.id } }),
  })

  // An empty list offers it itself.
  const empty = query.data?.items.length === 0
  const create = canGlobal("customers:write") ? <CompanyCreateDialog /> : null

  return (
    <DataTable instance={instance}>
      <DataTableToolbar className="flex-wrap gap-2">
        <Heading level="h2" className="me-auto">
          {m.companies()}
        </Heading>
        <DataTableSearch
          className="w-64 min-w-0 max-w-full"
          placeholder={m.search_name_or_tax_id()}
        />
        <Select
          size="small"
          value={status ?? ALL}
          onValueChange={(value) => {
            setStatus(value === ALL ? undefined : (value as CompanyStatus))
            pages.reset()
          }}
        >
          <SelectTrigger aria-label={m.status_filter()} className="w-40">
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value={ALL}>
              <OptionIcon of="all" />
              {m.all_statuses()}
            </SelectItem>
            {companyStatuses.map((value) => (
              <SelectItem key={value} value={value}>
                <OptionIcon of={value} />
                {companyStatusLabel[value]}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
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
              icon: Building2,
              action: create,
              heading: m.no_companies(),
              description: m.b2b_companies_appear_here(),
            },
          }}
        />
      )}
      <DataTablePagination />
    </DataTable>
  )
}
