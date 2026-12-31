import {
  Alert,
  Badge,
  buttonVariants,
  Container,
  createDataTableColumnHelper,
  DataTable,
  DataTablePagination,
  DataTableSearch,
  DataTableTable,
  DataTableToolbar,
  Text,
  toast,
  useDataTable,
} from "@openmers/ui"
import { Pencil, Shuffle } from "@openmers/ui/icons"
import { keepPreviousData, useMutation, useQuery, useQueryClient } from "@tanstack/react-query"
import { Link } from "@tanstack/react-router"
import { useState } from "react"
import { SettingsPage } from "../../components/SettingsPage"
import { rpc } from "../../lib/api"
import { toApiError } from "../../lib/apiError"
import { usePermissions } from "../../lib/permissions"
import { useCursorPages } from "../../lib/useCursorPages"
import { m } from "../../paraglide/messages.js"
import { RedirectCreateForm } from "./RedirectCreateForm"
import { RedirectDelete } from "./RedirectDelete"
import { RedirectImportForm } from "./RedirectImportForm"
import {
  emptyRedirect,
  importRedirectLines,
  type RedirectFormValues,
  type RedirectListItem,
  toCreateInput,
  validateRedirect,
} from "./redirectsForm"

export const REDIRECTS_PAGE_SIZE = 20

const column = createDataTableColumnHelper<RedirectListItem>()
const columns = [
  column.accessor("fromPath", { header: m.redirect_old_path() }),
  column.accessor("toPath", { header: m.redirect_new_path() }),
  column.accessor("status", {
    header: m.status(),
    cell: ({ row }) => <Badge>{row.original.status}</Badge>,
  }),
  column.accessor("source", {
    header: m.source(),
    cell: ({ row }) => (
      <Text size="small" className="text-muted-foreground">
        {row.original.source}
      </Text>
    ),
  }),
  column.display({
    id: "actions",
    header: "",
    cell: ({ row }) => (
      <div className="flex items-center justify-end gap-2">
        <Link
          to="/settings/redirects/edit"
          search={{ from: row.original.fromPath }}
          className={buttonVariants({ size: "small", variant: "secondary" })}
        >
          <Pencil aria-hidden />
          {m.edit()}
        </Link>
        <RedirectDelete fromPath={row.original.fromPath} />
      </div>
    ),
  }),
]

/** Settings → Redirects: manual entries, bulk import and delete for the active channel. */
export function RedirectsPage() {
  const pages = useCursorPages(REDIRECTS_PAGE_SIZE)
  const queryClient = useQueryClient()
  const { can } = usePermissions()
  const canWrite = can("settings:write")
  const [values, setValues] = useState<RedirectFormValues>(emptyRedirect)
  const [error, setError] = useState<string | null>(null)
  const [importText, setImportText] = useState("")
  const [q, setQ] = useState("")

  const query = useQuery({
    ...rpc.admin.redirects.list.queryOptions({
      input: { cursor: pages.cursor, limit: REDIRECTS_PAGE_SIZE, q: q.trim() || undefined },
    }),
    placeholderData: keepPreviousData,
  })
  const invalidate = () => {
    void queryClient.invalidateQueries({ queryKey: rpc.admin.redirects.key() })
  }
  const create = useMutation({
    mutationFn: (input: RedirectFormValues) => rpc.admin.redirects.create(toCreateInput(input)),
    onSuccess: () => {
      toast.success(m.redirect_added())
      setValues(emptyRedirect())
      setError(null)
      pages.reset()
      invalidate()
    },
    onError: (failure) => setError(toApiError(failure).message),
  })
  const importRows = useMutation({
    mutationFn: importRedirectLines,
    onSuccess: (result) => {
      toast.success(m.import_created_skipped({ created: result.created, skipped: result.skipped }))
      setImportText("")
      pages.reset()
      invalidate()
    },
    onError: (failure) => toast.error(toApiError(failure).message),
  })

  const instance = useDataTable({
    data: query.data?.items ?? [],
    columns,
    getRowId: (row) => row.fromPath,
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
  })

  return (
    <SettingsPage title={m.redirects()}>
      <Container>
        <DataTable instance={instance}>
          <DataTableToolbar className="flex-wrap gap-2">
            <DataTableSearch className="w-64 min-w-0 max-w-full" placeholder={m.search_paths()} />
          </DataTableToolbar>
          {query.error ? (
            <Alert variant="error">{toApiError(query.error).message}</Alert>
          ) : (
            <DataTableTable
              emptyState={{
                empty: {
                  icon: Shuffle,
                  heading: m.no_redirects(),
                  description: m.manual_and_imported_redirects_for_the_active_channel(),
                },
              }}
            />
          )}
          <DataTablePagination />
        </DataTable>
      </Container>
      <RedirectCreateForm
        values={values}
        error={error}
        canSave={canWrite}
        pending={create.isPending}
        onChange={setValues}
        onSubmit={() => {
          const found = validateRedirect(values)
          setError(found)
          if (!found) create.mutate(values)
        }}
      />
      {canWrite ? (
        <RedirectImportForm
          text={importText}
          canImport={canWrite}
          pending={importRows.isPending}
          onChange={setImportText}
          onSubmit={() => importRows.mutate(importText)}
        />
      ) : null}
    </SettingsPage>
  )
}
