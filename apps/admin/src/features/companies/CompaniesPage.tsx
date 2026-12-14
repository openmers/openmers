import {
  Alert,
  createDataTableColumnHelper,
  DataTable,
  DataTablePagination,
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
import { formatDate } from "../../lib/format"
import { usePermissions } from "../../lib/permissions"
import { useCursorPages } from "../../lib/useCursorPages"
import { CompanyCreateDialog } from "./CompanyCreateDialog"
import {
  type CompanyListItem,
  type CompanyStatus,
  companyStatusColor,
  companyStatuses,
  companyStatusLabel,
} from "./companiesForm"

const PAGE_SIZE = 20
const ALL = "all"

const column = createDataTableColumnHelper<CompanyListItem>()
const columns = [
  column.accessor("name", { header: "Company" }),
  column.accessor("taxId", {
    header: "Tax id",
    cell: ({ row }) => row.original.taxId ?? "—",
  }),
  column.accessor("taxIdType", {
    header: "Tax id type",
    cell: ({ row }) => row.original.taxIdType ?? "—",
  }),
  column.accessor("status", {
    header: "Status",
    cell: ({ row }) => (
      <StatusBadge color={companyStatusColor[row.original.status]}>
        {companyStatusLabel[row.original.status]}
      </StatusBadge>
    ),
  }),
  column.accessor("paymentTermsDays", {
    header: "Payment terms",
    cell: ({ row }) =>
      row.original.paymentTermsDays === null ? "—" : `${row.original.paymentTermsDays} days`,
  }),
  column.accessor("createdAt", {
    header: "Created",
    cell: ({ row }) => formatDate(row.original.createdAt),
  }),
]

export function CompaniesPage() {
  const navigate = useNavigate()
  const pages = useCursorPages(PAGE_SIZE)
  const { canGlobal } = usePermissions()
  const [q, setQ] = useState("")
  const [status, setStatus] = useState<CompanyStatus | undefined>()
  const query = useQuery({
    ...rpc.admin.companies.list.queryOptions({
      input: { cursor: pages.cursor, limit: PAGE_SIZE, q: q.trim() || undefined, status },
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

  return (
    <DataTable instance={instance} className="rounded-lg bg-card shadow-elevation-card-rest">
      <DataTableToolbar className="flex-wrap gap-2">
        <Heading level="h2" className="mr-auto">
          Companies
        </Heading>
        <DataTableSearch className="w-64 min-w-0 max-w-full" placeholder="Search name or tax id" />
        <Select
          size="small"
          value={status ?? ALL}
          onValueChange={(value) => {
            setStatus(value === ALL ? undefined : (value as CompanyStatus))
            pages.reset()
          }}
        >
          <SelectTrigger aria-label="Status filter" className="w-40">
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value={ALL}>All statuses</SelectItem>
            {companyStatuses.map((value) => (
              <SelectItem key={value} value={value}>
                {companyStatusLabel[value]}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
        {canGlobal("customers:write") ? <CompanyCreateDialog /> : null}
      </DataTableToolbar>
      {query.error ? (
        <Alert variant="error" className="m-6">
          {toApiError(query.error).message}
        </Alert>
      ) : (
        <DataTableTable
          emptyState={{
            empty: {
              heading: "No companies",
              description: "B2B companies appear here.",
            },
          }}
        />
      )}
      <DataTablePagination />
    </DataTable>
  )
}
