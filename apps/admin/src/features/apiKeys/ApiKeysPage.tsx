import {
  Alert,
  buttonVariants,
  Code,
  Container,
  createDataTableColumnHelper,
  DataTable,
  DataTableTable,
  StatusBadge,
  Text,
  useDataTable,
} from "@openmers/ui"
import { KeyRound, Plus } from "@openmers/ui/icons"
import { useQuery } from "@tanstack/react-query"
import { Link } from "@tanstack/react-router"
import { useState } from "react"
import { SettingsPage } from "../../components/SettingsPage"
import { rpc } from "../../lib/api"
import { toApiError } from "../../lib/apiError"
import { formatDate } from "../../lib/format"
import { usePermissions } from "../../lib/permissions"
import { m } from "../../paraglide/messages.js"
import {
  type ApiKeyListItem,
  channelsLabel,
  isRevoked,
  keyStatusColor,
  keyStatusLabel,
} from "./apiKeysForm"
import { RevokeApiKey } from "./RevokeApiKey"

const column = createDataTableColumnHelper<ApiKeyListItem>()

/** Machine API keys; the secret is never listed, only the prefix. */
export function ApiKeysPage() {
  const { can } = usePermissions()
  const query = useQuery(rpc.admin.apiKeys.list.queryOptions())
  const channels = useQuery({
    ...rpc.admin.channels.list.queryOptions(),
    enabled: can("channels:read"),
  })
  const columns = [
    column.accessor("name", { header: m.name(), enableSorting: true }),
    column.accessor("keyPrefix", {
      header: m.key_prefix(),
      enableSorting: true,
      cell: ({ row }) => <Code>{row.original.keyPrefix}</Code>,
    }),
    column.display({
      id: "permissions",
      header: m.permissions(),
      cell: ({ row }) => row.original.permissions.length,
    }),
    column.display({
      id: "channels",
      header: m.channels(),
      cell: ({ row }) => channelsLabel(row.original.channelIds, channels.data),
    }),
    column.accessor("createdAt", {
      header: m.created(),
      enableSorting: true,
      cell: ({ row }) => formatDate(row.original.createdAt),
    }),
    column.display({
      id: "lastUsedAt",
      header: m.last_used(),
      cell: ({ row }) =>
        row.original.lastUsedAt === null ? (
          <Text size="small" className="text-muted-foreground">
            {m.never()}
          </Text>
        ) : (
          formatDate(row.original.lastUsedAt)
        ),
    }),
    column.display({
      id: "expiresAt",
      header: m.expires(),
      cell: ({ row }) =>
        row.original.expiresAt === null ? (
          <Text size="small" className="text-muted-foreground">
            {m.never()}
          </Text>
        ) : (
          formatDate(row.original.expiresAt)
        ),
    }),
    column.display({
      id: "status",
      header: m.status(),
      cell: ({ row }) => (
        <StatusBadge color={keyStatusColor(row.original)}>
          {keyStatusLabel(row.original)}
        </StatusBadge>
      ),
    }),
    column.display({
      id: "actions",
      header: "",
      cell: ({ row }) =>
        can("apiKeys:write") && !isRevoked(row.original) ? (
          <RevokeApiKey apiKey={row.original} />
        ) : null,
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
  })

  return (
    <SettingsPage
      title={m.api_keys()}
      action={
        can("apiKeys:write") ? (
          <Link
            to="/settings/api-keys/new"
            className={buttonVariants({ size: "small", variant: "secondary" })}
          >
            <Plus aria-hidden />
            {m.create_api_key()}
          </Link>
        ) : null
      }
    >
      <Container>
        <DataTable instance={instance}>
          {query.error ? (
            <Alert variant="error">{toApiError(query.error).message}</Alert>
          ) : (
            <DataTableTable
              emptyState={{
                empty: {
                  icon: KeyRound,
                  heading: m.no_api_keys(),
                  description: m.create_a_key_to_let_a_script_call(),
                },
              }}
            />
          )}
        </DataTable>
      </Container>
    </SettingsPage>
  )
}
