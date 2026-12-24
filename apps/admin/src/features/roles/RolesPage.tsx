import {
  Alert,
  Badge,
  Button,
  createDataTableColumnHelper,
  DataTable,
  DataTableTable,
  DataTableToolbar,
  Heading,
  Text,
  useDataTable,
} from "@openmers/ui"
import { useQuery } from "@tanstack/react-query"
import { useNavigate } from "@tanstack/react-router"
import { useState } from "react"
import { rpc } from "../../lib/api"
import { toApiError } from "../../lib/apiError"
import { usePermissions } from "../../lib/permissions"
import { m } from "../../paraglide/messages.js"
import type { RoleListItem } from "./rolesForm"

const column = createDataTableColumnHelper<RoleListItem>()
const columns = [
  column.accessor("name", { header: m.name(), enableSorting: true }),
  column.accessor("code", { header: m.code(), enableSorting: true }),
  column.accessor("isSystem", {
    header: m.type(),
    cell: ({ row }) =>
      row.original.isSystem ? (
        <Badge>{m.system()}</Badge>
      ) : (
        <Text size="small" className="text-muted-foreground">
          {m.custom()}
        </Text>
      ),
  }),
  column.display({
    id: "permissions",
    header: m.permissions(),
    cell: ({ row }) => (row.original.isSystem ? m.all() : row.original.permissions.length),
  }),
  column.accessor("assignmentCount", { header: m.assignments(), enableSorting: true }),
]

/** Every role; a store has few, so the list is not paginated. */
export function RolesPage() {
  const navigate = useNavigate()
  const { can } = usePermissions()
  const query = useQuery(rpc.admin.roles.list.queryOptions())
  const [sorting, setSorting] = useState<{ id: string; desc: boolean } | null>(null)
  const instance = useDataTable({
    data: query.data ?? [],
    columns,
    getRowId: (row) => row.publicId,
    isLoading: query.isPending,
    clientSorting: true,
    sorting: { state: sorting, onSortingChange: setSorting },
    onRowClick: (_event, row) =>
      void navigate({ to: "/settings/roles/$roleId", params: { roleId: row.publicId } }),
  })

  return (
    <DataTable instance={instance}>
      <DataTableToolbar className="flex-wrap gap-2">
        <Heading level="h2">{m.roles()}</Heading>
        {can("roles:write") ? (
          <Button
            size="small"
            variant="secondary"
            className="ms-auto"
            onClick={() => navigate({ to: "/settings/roles/new" })}
          >
            {m.new_role()}
          </Button>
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
              heading: m.no_roles(),
              description: m.create_a_role_to_group_permissions_for_your(),
            },
          }}
        />
      )}
    </DataTable>
  )
}
