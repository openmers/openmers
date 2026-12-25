import {
  Alert,
  Container,
  createDataTableColumnHelper,
  DataTable,
  DataTablePagination,
  DataTableTable,
  DataTableToolbar,
  Input,
  useDataTable,
} from "@openmers/ui"
import { ScrollText } from "@openmers/ui/icons"
import { keepPreviousData, useQuery } from "@tanstack/react-query"
import { Link } from "@tanstack/react-router"
import { useState } from "react"
import { SettingsPage } from "../../components/SettingsPage"
import { rpc } from "../../lib/api"
import { toApiError } from "../../lib/apiError"
import { formatDate } from "../../lib/format"
import { useCursorPages } from "../../lib/useCursorPages"
import { m } from "../../paraglide/messages.js"

export const AUDIT_PAGE_SIZE = 20

type Row = {
  id: string
  createdAt: number
  actor: { type: string; id: number | null; name: string | null }
  action: string
  entityType: string | null
  entityPublicId: string | null
  channelId: number | null
}

const column = createDataTableColumnHelper<Row>()
const columns = [
  column.accessor("createdAt", {
    header: m.when(),
    cell: ({ row }) => formatDate(row.original.createdAt),
  }),
  column.display({
    id: "event",
    header: m.action(),
    cell: ({ row }) => row.original.action,
  }),
  column.display({
    id: "actor",
    header: m.actor(),
    cell: ({ row }) => row.original.actor.name ?? row.original.actor.type,
  }),
  column.accessor("entityType", {
    header: m.entity(),
    cell: ({ row }) => (
      <AuditEntity
        entityType={row.original.entityType}
        entityPublicId={row.original.entityPublicId}
      />
    ),
  }),
  column.accessor("channelId", {
    header: m.channel(),
    cell: ({ row }) =>
      row.original.channelId === null ? "global" : String(row.original.channelId),
  }),
]

function AuditEntity({
  entityType,
  entityPublicId,
}: {
  entityType: string | null
  entityPublicId: string | null
}) {
  if (!entityType) return "-"
  const label = entityPublicId ? `${entityType} · ${entityPublicId}` : entityType
  if (!entityPublicId) return entityType
  const className = "text-fg hover:underline"
  if (entityType === "product") {
    return (
      <Link to="/products/$productId" params={{ productId: entityPublicId }} className={className}>
        {label}
      </Link>
    )
  }
  if (entityType === "order") {
    return (
      <Link to="/orders/$orderId" params={{ orderId: entityPublicId }} className={className}>
        {label}
      </Link>
    )
  }
  if (entityType === "page") {
    return (
      <Link to="/pages/$pageId" params={{ pageId: entityPublicId }} className={className}>
        {label}
      </Link>
    )
  }
  if (entityType === "post") {
    return (
      <Link to="/blog/$postId" params={{ postId: entityPublicId }} className={className}>
        {label}
      </Link>
    )
  }
  return label
}

/** Settings → Audit log: read-only, newest first, scoped to the active channel. */
export function AuditPage() {
  const pages = useCursorPages(AUDIT_PAGE_SIZE)
  const [action, setAction] = useState("")
  const [entityType, setEntityType] = useState("")
  const query = useQuery({
    ...rpc.admin.audit.list.queryOptions({
      input: {
        cursor: pages.cursor,
        limit: AUDIT_PAGE_SIZE,
        action: action.trim() || undefined,
        entityType: entityType.trim() || undefined,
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
  })

  return (
    <SettingsPage title={m.audit_log()} hint={m.before_after_payloads_are_not_shown_they_may()}>
      <Container>
        <DataTable instance={instance}>
          <DataTableToolbar className="gap-2">
            <Input
              type="search"
              size="small"
              value={action}
              placeholder={m.filter_by_action()}
              aria-label={m.filter_by_action()}
              className="ms-auto w-56"
              onChange={(event) => {
                setAction(event.currentTarget.value)
                pages.reset()
              }}
            />
            <Input
              type="search"
              size="small"
              value={entityType}
              placeholder={m.filter_by_entity_type()}
              aria-label={m.filter_by_entity_type()}
              className="w-56"
              onChange={(event) => {
                setEntityType(event.currentTarget.value)
                pages.reset()
              }}
            />
          </DataTableToolbar>
          {query.error ? (
            <Alert variant="error">{toApiError(query.error).message}</Alert>
          ) : (
            <DataTableTable
              emptyState={{
                empty: {
                  icon: ScrollText,
                  heading: m.no_audit_rows(),
                  description: m.admin_actions_appear_here(),
                },
              }}
            />
          )}
          <DataTablePagination />
        </DataTable>
      </Container>
    </SettingsPage>
  )
}
