import {
  Alert,
  Button,
  createDataTableColumnHelper,
  DataTable,
  DataTablePagination,
  DataTableTable,
  Prompt,
  PromptAction,
  PromptCancel,
  PromptContent,
  PromptDescription,
  PromptFooter,
  PromptHeader,
  PromptTitle,
  toast,
  useDataTable,
} from "@openmers/ui"
import { Image, Trash2 } from "@openmers/ui/icons"
import { keepPreviousData, useMutation, useQuery, useQueryClient } from "@tanstack/react-query"
import { useState } from "react"
import { OptionIcon } from "../../components/OptionIcon"
import { rpc } from "../../lib/api"
import { toApiError } from "../../lib/apiError"
import { formatBytes, formatDate } from "../../lib/format"
import { usePermissions } from "../../lib/permissions"
import { useCursorPages } from "../../lib/useCursorPages"
import { m } from "../../paraglide/messages.js"
import { MediaDetails } from "./MediaDetails"
import { MediaToolbar } from "./MediaToolbar"

const PAGE_SIZE = 20
// The API answers IN_USE as CONFLICT; on delete that always means something still references it.
const IN_USE = m.this_file_is_still_used_by_a_product()

export type MediaRow = {
  id: string
  bucket: "public" | "private"
  mime: string | null
  bytes: number | null
  fileName: string | null
  image: { url: string } | null
  alt?: string | null
  folder?: string | null
  videoUrl?: string | null
  createdAt: number
}

const kindOf = (mime: string | null = null) =>
  mime === "application/pdf" ? mime : mime?.startsWith("video/") ? "video/" : "other"

const column = createDataTableColumnHelper<MediaRow>()

/** Media library: newest files first, with delete for files nothing references. */
export function MediaPage() {
  const queryClient = useQueryClient()
  const { can } = usePermissions()
  const canDelete = can("media:write")
  const pages = useCursorPages(PAGE_SIZE)
  const [removeId, setRemoveId] = useState<string | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [q, setQ] = useState("")
  const [folder, setFolder] = useState<string | undefined>(undefined)
  const [mime, setMime] = useState<string | undefined>(undefined)
  const query = useQuery({
    ...rpc.admin.media.list.queryOptions({
      input: { cursor: pages.cursor, limit: PAGE_SIZE, mime, folder, q: q.trim() || undefined },
    }),
    placeholderData: keepPreviousData,
  })
  const remove = useMutation({
    mutationFn: (id: string) => rpc.admin.media.delete({ id }),
    onSuccess: () => {
      toast.success(m.file_deleted())
      setRemoveId(null)
      void queryClient.invalidateQueries({ queryKey: rpc.admin.media.key() })
    },
    onError: (failure) => {
      const apiError = toApiError(failure)
      setRemoveId(null)
      setError(apiError.code === "CONFLICT" ? IN_USE : apiError.message)
    },
  })

  const columns = [
    column.display({
      id: "preview",
      header: m.preview(),
      cell: ({ row }) =>
        row.original.image && row.original.mime?.startsWith("image/") ? (
          <img
            src={row.original.image.url}
            alt=""
            className="size-10 rounded-md bg-muted object-cover"
          />
        ) : (
          <span className="flex items-center gap-2 text-sm text-muted-foreground">
            <OptionIcon of={kindOf(row.original.mime)} />
            {row.original.mime ?? m.file()}
          </span>
        ),
    }),
    column.display({
      id: "file",
      header: m.file(),
      cell: ({ row }) => row.original.fileName ?? row.original.id,
    }),
    column.display({
      id: "alt",
      header: m.alternative_text(),
      cell: ({ row }) => row.original.alt ?? "-",
    }),
    column.display({
      id: "folder",
      header: m.folder(),
      cell: ({ row }) => row.original.folder ?? "-",
    }),
    column.accessor("bytes", {
      header: m.size(),
      cell: ({ row }) => (row.original.bytes === null ? "-" : formatBytes(row.original.bytes)),
    }),
    column.accessor("createdAt", {
      header: m.created(),
      cell: ({ row }) => formatDate(row.original.createdAt),
    }),
    ...(canDelete
      ? [
          column.display({
            id: "actions",
            header: "",
            cell: ({ row }) => (
              <div className="flex justify-end gap-2">
                <MediaDetails file={row.original} />
                <Button
                  size="small"
                  variant="danger"
                  aria-label={m.delete_6({ id: row.original.id })}
                  onClick={() => {
                    setError(null)
                    setRemoveId(row.original.id)
                  }}
                >
                  <Trash2 aria-hidden />
                  {m.delete()}
                </Button>
              </div>
            ),
          }),
        ]
      : []),
  ]

  const instance = useDataTable({
    data: query.data?.items ?? [],
    columns,
    getRowId: (row) => row.id,
    isLoading: query.isPending,
    search: {
      state: q,
      onSearchChange: (next) => {
        setQ(next)
        pages.reset()
      },
    },
    pagination: pages.pagination(query.data?.nextCursor),
    hasNextPage: Boolean(query.data?.nextCursor),
  })

  return (
    <DataTable instance={instance}>
      <MediaToolbar
        mime={mime}
        folder={folder}
        onFolderChange={(next) => {
          setFolder(next)
          pages.reset()
        }}
        onMimeChange={(next) => {
          setMime(next)
          pages.reset()
        }}
      />
      {error ? (
        <Alert variant="error" className="mx-6 mb-4">
          {error}
        </Alert>
      ) : null}
      {query.error ? (
        <Alert variant="error" className="m-6">
          {toApiError(query.error).message}
        </Alert>
      ) : (
        <DataTableTable
          emptyState={{
            empty: {
              icon: Image,
              heading: m.no_files(),
              description: m.uploaded_files_appear_here(),
            },
          }}
        />
      )}
      <DataTablePagination />
      <Prompt open={removeId !== null} onOpenChange={(open) => !open && setRemoveId(null)}>
        <PromptContent>
          <PromptHeader>
            <PromptTitle>{m.delete_file()}</PromptTitle>
            <PromptDescription>
              {m.the_file_is_removed_permanently_files_still_in()}
            </PromptDescription>
          </PromptHeader>
          <PromptFooter>
            <PromptCancel disabled={remove.isPending}>{m.keep_2()}</PromptCancel>
            <PromptAction
              isLoading={remove.isPending}
              onClick={() => removeId && remove.mutate(removeId)}
            >
              {m.delete()}
            </PromptAction>
          </PromptFooter>
        </PromptContent>
      </Prompt>
    </DataTable>
  )
}
