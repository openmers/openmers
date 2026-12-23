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
  kindLabel,
  permissionsLabel,
  serverErrorMessage,
  statusColor,
  statusLabel,
} from "./appsForm"
import { ResumeWebhooks } from "./ResumeWebhooks"
import { RotateWebhookSecret } from "./RotateWebhookSecret"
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
        row.original.webhooksSuspended ? (
          <StatusBadge color="red">Suspended</StatusBadge>
        ) : (
          <Text size="small" className="text-muted-foreground">
            {row.original.webhookUrls.length > 0 ? row.original.webhookUrls.length : "—"}
          </Text>
        ),
    }),
    column.display({
      id: "actions",
      header: "",
      cell: ({ row }) => {
        if (!canWrite) return null
        const app = row.original
        const installed = app.status !== "uninstalled"
        return (
          <div className="flex items-center justify-end gap-2">
            {app.webhooksSuspended ? <ResumeWebhooks app={app} /> : null}
            {installed && app.webhookUrls.length > 0 ? <RotateWebhookSecret app={app} /> : null}
            {installed ? <UninstallApp app={app} /> : null}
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
