import {
  Alert,
  Button,
  createDataTableColumnHelper,
  DataTable,
  DataTablePagination,
  DataTableSearch,
  DataTableTable,
  DataTableToolbar,
  Heading,
  StatusBadge,
  useDataTable,
} from "@openmers/ui"
import { Layers, Plus } from "@openmers/ui/icons"
import { keepPreviousData, useQuery } from "@tanstack/react-query"
import { useState } from "react"
import { rpc } from "../../lib/api"
import { toApiError } from "../../lib/apiError"
import { formatDate } from "../../lib/format"
import { useCursorPages } from "../../lib/useCursorPages"
import { m } from "../../paraglide/messages.js"
import { ContentEntryDialog } from "./ContentEntryDialog"
import type { ContentEntry, ContentType } from "./types"

const PAGE_SIZE = 20

const column = createDataTableColumnHelper<ContentEntry>()
const columns = [
  column.accessor("name", { header: m.name() }),
  column.accessor("handle", { header: m.handle() }),
  column.accessor("status", {
    header: m.status(),
    cell: ({ row }) => (
      <StatusBadge color={row.original.status === "active" ? "green" : "grey"}>
        {row.original.status === "active" ? m.active() : m.draft()}
      </StatusBadge>
    ),
  }),
  column.accessor("updatedAt", {
    header: m.changed(),
    cell: ({ row }) => formatDate(row.original.updatedAt),
  }),
]

/** Entries of one content type; a row opens its form. */
export function ContentEntriesTable({ type, canWrite }: { type: ContentType; canWrite: boolean }) {
  const pages = useCursorPages(PAGE_SIZE)
  const [q, setQ] = useState("")
  const [editing, setEditing] = useState<ContentEntry | "new" | null>(null)
  const query = useQuery({
    ...rpc.admin.contentEntries.list.queryOptions({
      input: { typeId: type.id, q: q || undefined, cursor: pages.cursor, limit: PAGE_SIZE },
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
    onRowClick: (_event, row) => setEditing(row),
  })
  // An empty list offers it itself.
  const empty = query.data?.items.length === 0
  const create = canWrite ? (
    <Button size="small" variant="secondary" onClick={() => setEditing("new")}>
      <Plus aria-hidden />
      {m.new_entry()}
    </Button>
  ) : null

  return (
    <DataTable instance={instance}>
      <DataTableToolbar className="flex-wrap gap-2">
        <Heading level="h2">{m.entries()}</Heading>
        <div className="ms-auto flex items-center gap-2">
          <DataTableSearch placeholder={m.search_entries()} />
          {empty ? null : create}
        </div>
      </DataTableToolbar>
      {query.error ? (
        <Alert variant="error" className="m-6">
          {toApiError(query.error).message}
        </Alert>
      ) : (
        <DataTableTable
          emptyState={{
            empty: {
              icon: Layers,
              action: create,
              heading: m.no_entries(),
              description: m.add_the_fields_below_then_an_entry(),
            },
            filtered: { heading: m.nothing_found_2(), description: m.try_another_name() },
          }}
        />
      )}
      <DataTablePagination />
      <ContentEntryDialog
        typeId={type.id}
        entry={editing === "new" ? undefined : (editing ?? undefined)}
        open={editing !== null}
        canWrite={canWrite}
        onClose={() => setEditing(null)}
      />
    </DataTable>
  )
}
