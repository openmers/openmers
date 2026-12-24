import {
  Alert,
  createDataTableColumnHelper,
  DataTable,
  DataTableTable,
  DataTableToolbar,
  Heading,
  StatusBadge,
  useDataTable,
} from "@openmers/ui"
import { useQuery } from "@tanstack/react-query"
import { useNavigate } from "@tanstack/react-router"
import { useState } from "react"
import { rpc } from "../../lib/api"
import { toApiError } from "../../lib/apiError"
import { usePermissions } from "../../lib/permissions"
import { m } from "../../paraglide/messages.js"
import { type AdminListItem, assignmentsLabel, statusColor, statusLabel } from "./adminsForm"
import { InviteAdmin } from "./InviteAdmin"

const column = createDataTableColumnHelper<AdminListItem>()

/** Every admin; a store has few, so the list is not paginated. */
export function AdminsPage() {
  const navigate = useNavigate()
  const { can } = usePermissions()
  const query = useQuery(rpc.admin.admins.list.queryOptions())
  const channels = useQuery({
    ...rpc.admin.channels.list.queryOptions(),
    enabled: can("channels:read"),
  })
  const columns = [
    column.accessor("name", { header: m.name(), enableSorting: true }),
    column.accessor("email", { header: m.email(), enableSorting: true }),
    column.accessor("status", {
      header: m.status(),
      cell: ({ row }) => (
        <StatusBadge color={statusColor(row.original.status)}>
          {statusLabel(row.original.status)}
        </StatusBadge>
      ),
    }),
    column.accessor("twoFactor", {
      header: m.two_step_sign_in(),
      cell: ({ row }) => (row.original.twoFactor ? m.on() : m.off()),
    }),
    column.display({
      id: "assignments",
      header: m.assignments(),
      cell: ({ row }) => assignmentsLabel(row.original.assignments, channels.data),
    }),
  ]
  const [sorting, setSorting] = useState<{ id: string; desc: boolean } | null>(null)
  const instance = useDataTable({
    data: query.data ?? [],
    columns,
    getRowId: (row) => row.publicId,
    isLoading: query.isPending,
    clientSorting: true,
    sorting: { state: sorting, onSortingChange: setSorting },
    onRowClick: (_event, row) =>
      void navigate({ to: "/settings/admins/$adminId", params: { adminId: row.publicId } }),
  })

  return (
    <DataTable instance={instance}>
      <DataTableToolbar className="flex-wrap gap-2">
        <Heading level="h2">{m.admins()}</Heading>
        {can("admins:write") ? <InviteAdmin /> : null}
      </DataTableToolbar>
      {query.error ? (
        <Alert variant="error" className="m-6">
          {toApiError(query.error).message}
        </Alert>
      ) : (
        <DataTableTable
          emptyState={{
            empty: {
              heading: m.no_admins(),
              description: m.invite_a_teammate_to_manage_the_store(),
            },
          }}
        />
      )}
    </DataTable>
  )
}
