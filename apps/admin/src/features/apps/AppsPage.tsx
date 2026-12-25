import {
  Alert,
  Container,
  createDataTableColumnHelper,
  DataTable,
  DataTableTable,
  StatusBadge,
  Text,
  useDataTable,
} from "@openmers/ui"
import { Blocks } from "@openmers/ui/icons"
import { useQuery } from "@tanstack/react-query"
import { SettingsSection } from "../../components/SettingsPage"
import { rpc } from "../../lib/api"
import { formatDate } from "../../lib/format"
import { usePermissions } from "../../lib/permissions"
import { m } from "../../paraglide/messages.js"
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
    column.accessor("name", { header: m.name() }),
    column.display({
      id: "kind",
      header: m.kind(),
      cell: ({ row }) => kindLabel(row.original.kind),
    }),
    column.display({
      id: "status",
      header: m.status(),
      cell: ({ row }) => (
        <StatusBadge color={statusColor(row.original.status)}>
          {statusLabel(row.original.status)}
        </StatusBadge>
      ),
    }),
    column.display({
      id: "permissions",
      header: m.permissions(),
      cell: ({ row }) => (
        <Text size="small" className="text-muted-foreground">
          {permissionsLabel(row.original.permissions)}
        </Text>
      ),
    }),
    column.display({
      id: "version",
      header: m.version(),
      cell: ({ row }) => appVersionLabel(row.original),
    }),
    column.accessor("createdAt", {
      header: m.created(),
      cell: ({ row }) => formatDate(row.original.createdAt),
    }),
    column.display({
      id: "webhooks",
      header: m.webhooks(),
      cell: ({ row }) =>
        row.original.webhooksSuspended ? (
          <StatusBadge color="red">{m.suspended()}</StatusBadge>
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
    <SettingsSection title={m.installed_apps()}>
      <Container>
        <DataTable instance={instance}>
          {query.error ? (
            <Alert variant="error">{serverErrorMessage(query.error)}</Alert>
          ) : (
            <DataTableTable
              emptyState={{
                empty: {
                  icon: Blocks,
                  heading: m.no_apps_installed(),
                  description: m.apps_you_install_for_this_store_appear_here(),
                },
              }}
            />
          )}
        </DataTable>
      </Container>
    </SettingsSection>
  )
}
