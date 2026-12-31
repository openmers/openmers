import {
  Alert,
  buttonVariants,
  cn,
  createDataTableColumnHelper,
  DataTable,
  DataTablePagination,
  DataTableTable,
  DataTableToolbar,
  Heading,
  useDataTable,
} from "@openmers/ui"
import { Plus, Tag } from "@openmers/ui/icons"
import { keepPreviousData, useQuery } from "@tanstack/react-query"
import { Link, useNavigate } from "@tanstack/react-router"
import { rpc } from "../../lib/api"
import { toApiError } from "../../lib/apiError"
import { usePermissions } from "../../lib/permissions"
import { useCursorPages } from "../../lib/useCursorPages"
import { m } from "../../paraglide/messages.js"
import type { PostTagListItem } from "./tagsForm"

export const TAGS_PAGE_SIZE = 100

const column = createDataTableColumnHelper<PostTagListItem>()
const columns = [
  column.accessor("name", { header: m.name(), cell: ({ row }) => row.original.name || "—" }),
  column.accessor("slug", { header: m.slug() }),
]

/** All blog tags (global). */
export function PostTagsPage() {
  const tags = useCursorPages(TAGS_PAGE_SIZE)
  const navigate = useNavigate()
  const { can } = usePermissions()
  const query = useQuery({
    ...rpc.admin.postTags.list.queryOptions({
      input: { cursor: tags.cursor, limit: TAGS_PAGE_SIZE },
    }),
    placeholderData: keepPreviousData,
  })
  const instance = useDataTable({
    data: query.data?.items ?? [],
    columns,
    getRowId: (row) => row.publicId,
    isLoading: query.isPending,
    pagination: tags.pagination(query.data?.nextCursor),
    hasNextPage: Boolean(query.data?.nextCursor),
    onRowClick: (_event, row) =>
      void navigate({ to: "/blog/tags/$tagId", params: { tagId: row.publicId } }),
  })

  // An empty list offers it itself.
  const empty = query.data?.items.length === 0
  const create = can("pages:write") ? (
    <Link
      to="/blog/tags/new"
      className={cn(buttonVariants({ size: "small", variant: "secondary" }), "ms-auto")}
    >
      <Plus aria-hidden />
      {m.new_tag()}
    </Link>
  ) : null

  return (
    <DataTable instance={instance}>
      <DataTableToolbar className="flex-wrap gap-2">
        <Heading level="h2">{m.blog_tags()}</Heading>
        {empty ? null : create}
      </DataTableToolbar>
      {query.error ? (
        <Alert variant="error" className="m-6">
          {toApiError(query.error).message}
        </Alert>
      ) : (
        <DataTableTable
          emptyState={{
            empty: {
              icon: Tag,
              action: create,
              heading: m.no_tags(),
              description: m.create_tags_to_group_blog_posts(),
            },
          }}
        />
      )}
      <DataTablePagination />
    </DataTable>
  )
}
