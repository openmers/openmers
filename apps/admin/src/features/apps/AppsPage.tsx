import {
  Alert,
  createDataTableColumnHelper,
  DataTable,
  DataTableTable,
  DataTableToolbar,
  Heading,
  StatusBadge,
  Text,
  useDataTable,
} from "@openmers/ui"
import { useQuery } from "@tanstack/react-query"
import { rpc } from "../../lib/api"
import { formatDate } from "../../lib/format"
import { usePermissions } from "../../lib/permissions"
import {
  type AppListItem,
  appVersionLabel,
  isWebhooksSuspended,
  kindLabel,
  permissionsLabel,
  serverErrorMessage,
  statusColor,
  statusLabel,
} from "./appsForm"
import { ResumeWebhooks } from "./ResumeWebhooks"
import { UninstallApp } from "./UninstallApp"

const column = createDataTableColumnHelper<AppListItem>()

/** Installed apps; tokens are never listed, only the public id is used for actions. */
export function AppsPage() {
  const { canGlobal } = usePermissions()
  const canWrite = canGlobal("apps:write")
  const query = useQuery(rpc.admin.apps.list.queryOptions())
  const columns = [
    column.accessor("name", { header: "Name" }),
    column.display({
      id: "kind",
      header: "Kind",
      cell: ({ row }) => kindLabel(row.original.kind),
    }),
    column.display({
      id: "status",
      header: "Status",
      cell: ({ row }) => (
        <StatusBadge color={statusColor(row.original.status)}>
          {statusLabel(row.original.status)}
        </StatusBadge>
      ),
    }),
    column.display({
      id: "permissions",
      header: "Permissions",
      cell: ({ row }) => (
        <Text size="small" className="text-muted-foreground">
          {permissionsLabel(row.original.permissions)}
        </Text>
      ),
    }),
    column.display({
      id: "version",
      header: "Version",
      cell: ({ row }) => appVersionLabel(row.original),
    }),
    column.accessor("createdAt", {
      header: "Created",
      cell: ({ row }) => formatDate(row.original.createdAt),
    }),
    column.display({
      id: "webhooks",
      header: "Webhooks",
      cell: ({ row }) =>
        isWebhooksSuspended(row.original) ? (
          <StatusBadge color="red">Suspended</StatusBadge>
        ) : (
          <Text size="small" className="text-muted-foreground">
            —
          </Text>
        ),
    }),
    column.display({
      id: "actions",
      header: "",
      cell: ({ row }) => {
        if (!canWrite) return null
        const app = row.original
        const suspended = isWebhooksSuspended(app)
        return (
          <div className="flex items-center justify-end gap-2">
            {suspended ? <ResumeWebhooks app={app} /> : null}
            {app.status === "uninstalled" ? null : <UninstallApp app={app} />}
          </div>
        )
      },
    }),
  ]
  const instance = useDataTable({
    data: query.data?.items ?? [],
    columns,
    getRowId: (row) => row.id,
    isLoading: query.isPending,
  })

  return (
    <DataTable instance={instance} className="rounded-lg bg-card shadow-elevation-card-rest">
      <DataTableToolbar className="flex-wrap gap-2">
        <Heading level="h2">Apps</Heading>
      </DataTableToolbar>
      {query.error ? (
        <Alert variant="error" className="m-6">
          {serverErrorMessage(query.error)}
        </Alert>
      ) : (
        <DataTableTable
          emptyState={{
            empty: {
              heading: "No apps installed",
              description: "Apps you install for this store appear here.",
            },
          }}
        />
      )}
    </DataTable>
  )
}
