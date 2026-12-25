import {
  Alert,
  buttonVariants,
  createDataTableColumnHelper,
  createDataTableCommandHelper,
  DataTable,
  DataTableCommandBar,
  DataTablePagination,
  type DataTableRowSelectionState,
  DataTableTable,
  DataTableToolbar,
  Heading,
  Input,
  useDataTable,
} from "@openmers/ui"
import { Users } from "@openmers/ui/icons"
import { keepPreviousData, useQuery } from "@tanstack/react-query"
import { Link } from "@tanstack/react-router"
import { useState } from "react"
import { ListViews } from "../../components/ListViews"
import { rpc } from "../../lib/api"
import { toApiError } from "../../lib/apiError"
import { formatDate } from "../../lib/format"
import { usePermissions } from "../../lib/permissions"
import { statusLabel } from "../../lib/statusLabel"
import { useCursorPages } from "../../lib/useCursorPages"
import { useListColumns } from "../../lib/useListColumns"
import { useRowLink } from "../../lib/useRowLink"
import { m } from "../../paraglide/messages.js"
import { type BulkTagAction, CustomerBulkTagDialog } from "./CustomerBulkTagDialog"
import { CustomerCreateDialog } from "./CustomerCreateDialog"
import { CustomerFilters, type CustomerState } from "./CustomerFilters"
import { CustomerImportButton } from "./CustomerImportButton"
import { CustomerTagManager } from "./CustomerTagManager"

const PAGE_SIZE = 20

type Row = {
  id: string
  email: string
  firstName: string | null
  lastName: string | null
  phone: string | null
  state: string
  createdAt: number
}

const column = createDataTableColumnHelper<Row>()
const command = createDataTableCommandHelper().command
const columns = [
  column.select(),
  column.accessor("email", { header: m.customer() }),
  column.accessor("firstName", {
    header: m.name(),
    cell: ({ row }) =>
      [row.original.firstName, row.original.lastName].filter(Boolean).join(" ") || "-",
  }),
  column.accessor("phone", {
    header: m.phone(),
    cell: ({ row }) => row.original.phone ?? "-",
  }),
  column.accessor("state", {
    header: m.status(),
    cell: ({ row }) => statusLabel(row.original.state),
  }),
  column.accessor("createdAt", {
    header: m.created(),
    cell: ({ row }) => formatDate(row.original.createdAt),
  }),
]

export function CustomersPage() {
  const rowLink = useRowLink<Row>((row) => ({
    to: "/customers/$customerId",
    params: { customerId: row.id },
  }))
  const pages = useCursorPages(PAGE_SIZE)
  const listColumns = useListColumns("customers")
  const [q, setQ] = useState("")
  const [state, setState] = useState<CustomerState | undefined>()
  const [tag, setTag] = useState<string | undefined>()
  const [selection, setSelection] = useState<DataTableRowSelectionState>({})
  const refilter = () => {
    setSelection({})
    pages.reset()
  }
  const [bulkAction, setBulkAction] = useState<BulkTagAction | null>(null)
  const canWrite = usePermissions().can("customers:write")
  const query = useQuery({
    ...rpc.admin.customers.list.queryOptions({
      input: { cursor: pages.cursor, limit: PAGE_SIZE, q: q.trim() || undefined, state, tag },
    }),
    placeholderData: keepPreviousData,
  })
  const instance = useDataTable({
    data: query.data?.items ?? [],
    columns,
    getRowId: (row) => row.id,
    isLoading: query.isPending,
    pagination: pages.pagination(query.data?.nextCursor, () => setSelection({})),
    hasNextPage: Boolean(query.data?.nextCursor),
    rowSelection: canWrite
      ? { state: selection, onRowSelectionChange: setSelection, enableRowSelection: true }
      : undefined,
    commands: canWrite
      ? [
          command({ label: m.add_tag(), shortcut: "t", action: () => setBulkAction("add") }),
          command({ label: m.remove_tag(), shortcut: "u", action: () => setBulkAction("remove") }),
        ]
      : undefined,
    columnVisibility: listColumns.columnVisibility,
    ...rowLink,
  })

  // An empty list offers it itself.
  const empty = query.data?.items.length === 0
  const create = canWrite ? <CustomerCreateDialog /> : null

  return (
    <DataTable instance={instance}>
      <DataTableToolbar className="flex-wrap gap-2">
        <Heading level="h2">{m.customers()}</Heading>
        <Link
          to="/customers/groups"
          className={buttonVariants({ variant: "secondary", size: "small" })}
        >
          {m.groups()}
        </Link>
        {canWrite ? <CustomerImportButton /> : null}
        {empty ? null : create}
        <CustomerTagManager />
        <CustomerFilters
          state={state}
          tag={tag}
          onStateChange={(next) => {
            setState(next)
            refilter()
          }}
          onTagChange={(next) => {
            setTag(next)
            refilter()
          }}
        />
        <ListViews
          screen="customers"
          instance={instance}
          columns={listColumns}
          filters={{ q: q.trim(), state, tag }}
          onApply={(view) => {
            setQ(view.q ?? "")
            setState(view.state as CustomerState | undefined)
            setTag(view.tag)
            refilter()
          }}
        />
        <Input
          type="search"
          size="small"
          value={q}
          placeholder={m.search_email_name_or_phone()}
          aria-label={m.search_customers()}
          className="ms-auto w-64"
          onChange={(event) => {
            setQ(event.currentTarget.value)
            refilter()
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
              icon: Users,
              action: create,
              heading: m.no_customers(),
              description: m.customers_appear_here(),
            },
          }}
        />
      )}
      <DataTablePagination />
      <DataTableCommandBar selectedLabel={(count) => m.selected({ count })} />
      <CustomerBulkTagDialog
        action={bulkAction}
        customerIds={Object.keys(selection)}
        onClose={() => setBulkAction(null)}
        onDone={() => setSelection({})}
      />
    </DataTable>
  )
}
