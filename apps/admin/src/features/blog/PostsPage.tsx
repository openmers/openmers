import {
  Alert,
  buttonVariants,
  createDataTableColumnHelper,
  DataTable,
  DataTablePagination,
  DataTableSearch,
  DataTableTable,
  DataTableToolbar,
  Heading,
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
  StatusBadge,
  Text,
  useDataTable,
} from "@openmers/ui"
import { Newspaper, Plus } from "@openmers/ui/icons"
import { keepPreviousData, useQuery } from "@tanstack/react-query"
import { Link, useNavigate } from "@tanstack/react-router"
import { useState } from "react"
import { OptionIcon } from "../../components/OptionIcon"
import { ScheduledBadge } from "../../components/ScheduledBadge"
import { rpc } from "../../lib/api"
import { toApiError } from "../../lib/apiError"
import { dateInput } from "../../lib/dateInput"
import { usePermissions } from "../../lib/permissions"
import { useCursorPages } from "../../lib/useCursorPages"
import { m } from "../../paraglide/messages.js"
import type { PostListItem } from "./postsForm"

export const POSTS_PAGE_SIZE = 100

const ALL = "all"
type PostStatus = "draft" | "published"

const column = createDataTableColumnHelper<PostListItem>()
const columns = [
  column.accessor("title", { header: m.title(), cell: ({ row }) => row.original.title || "—" }),
  column.accessor("slug", { header: m.slug() }),
  column.accessor("status", {
    header: m.status(),
    cell: ({ row }) => {
      const scheduled =
        row.original.status === "published" &&
        row.original.publishedAt !== null &&
        row.original.publishedAt > Date.now()
      if (scheduled) {
        return <ScheduledBadge at={row.original.publishedAt ?? 0} />
      }
      return (
        <StatusBadge color={row.original.status === "published" ? "green" : "grey"}>
          {row.original.status === "published" ? m.published() : m.draft()}
        </StatusBadge>
      )
    },
  }),
  column.accessor("publishedAt", {
    header: m.published(),
    cell: ({ row }) => (
      <Text size="small" className="text-muted-foreground">
        {row.original.publishedAt ? dateInput(row.original.publishedAt).replace("T", " ") : "—"}
      </Text>
    ),
  }),
]

/** Blog posts of the active channel, newest published first. */
export function PostsPage() {
  const posts = useCursorPages(POSTS_PAGE_SIZE)
  const navigate = useNavigate()
  const { can } = usePermissions()
  const [status, setStatus] = useState<PostStatus | undefined>()
  const [q, setQ] = useState("")
  const query = useQuery({
    ...rpc.admin.posts.list.queryOptions({
      input: { cursor: posts.cursor, limit: POSTS_PAGE_SIZE, status, q: q.trim() || undefined },
    }),
    placeholderData: keepPreviousData,
  })
  const instance = useDataTable({
    data: query.data?.items ?? [],
    columns,
    getRowId: (row) => row.publicId,
    isLoading: query.isPending,
    pagination: posts.pagination(query.data?.nextCursor),
    hasNextPage: Boolean(query.data?.nextCursor),
    search: {
      state: q,
      onSearchChange: (next) => {
        setQ(next)
        posts.reset()
      },
    },
    onRowClick: (_event, row) =>
      void navigate({ to: "/blog/$postId", params: { postId: row.publicId } }),
  })

  // An empty list offers it itself.
  const empty = query.data?.items.length === 0
  const create = can("pages:write") ? (
    <Link to="/blog/new" className={buttonVariants({ size: "small", variant: "secondary" })}>
      <Plus aria-hidden />
      {m.new_post()}
    </Link>
  ) : null

  return (
    <DataTable instance={instance}>
      <DataTableToolbar className="flex-wrap gap-2">
        <Heading level="h2" className="me-auto">
          {m.blog()}
        </Heading>
        <DataTableSearch className="w-64 min-w-0 max-w-full" placeholder={m.search_title()} />
        <Select
          size="small"
          value={status ?? ALL}
          onValueChange={(value) => {
            setStatus(value === ALL ? undefined : (value as PostStatus))
            posts.reset()
          }}
        >
          <SelectTrigger aria-label={m.status_filter()} className="w-44">
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value={ALL}>
              <OptionIcon of="all" />
              {m.all_statuses()}
            </SelectItem>
            <SelectItem value="draft">
              <OptionIcon of="draft" />
              {m.draft()}
            </SelectItem>
            <SelectItem value="published">
              <OptionIcon of="published" />
              {m.published()}
            </SelectItem>
          </SelectContent>
        </Select>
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
              icon: Newspaper,
              action: create,
              heading: m.no_posts(),
              description: m.blog_posts_for_the_active_channel_appear_here(),
            },
          }}
        />
      )}
      <DataTablePagination />
    </DataTable>
  )
}
