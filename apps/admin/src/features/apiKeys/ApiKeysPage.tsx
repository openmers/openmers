import {
  Alert,
  Code,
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
import { useState } from "react"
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
import { CreateApiKey } from "./CreateApiKey"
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
    <DataTable instance={instance}>
      <DataTableToolbar className="flex-wrap gap-2">
        <Heading level="h2">{m.api_keys()}</Heading>
        {can("apiKeys:write") ? <CreateApiKey /> : null}
      </DataTableToolbar>
      {query.error ? (
        <Alert variant="error" className="m-6">
          {toApiError(query.error).message}
        </Alert>
      ) : (
        <DataTableTable
          emptyState={{
            empty: {
              heading: m.no_api_keys(),
              description: m.create_a_key_to_let_a_script_call(),
            },
          }}
        />
      )}
    </DataTable>
  )
}
