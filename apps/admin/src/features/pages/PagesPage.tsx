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
import { FileText, Plus } from "@openmers/ui/icons"
import { keepPreviousData, useQuery } from "@tanstack/react-query"
import { Link } from "@tanstack/react-router"
import { useState } from "react"
import { OptionIcon } from "../../components/OptionIcon"
import { ScheduledBadge } from "../../components/ScheduledBadge"
import { rpc } from "../../lib/api"
import { toApiError } from "../../lib/apiError"
import { dateInput } from "../../lib/dateInput"
import { usePermissions } from "../../lib/permissions"
import { statusLabel } from "../../lib/statusLabel"
import { useCursorPages } from "../../lib/useCursorPages"
import { useRowLink } from "../../lib/useRowLink"
import { m } from "../../paraglide/messages.js"
import type { PageListItem } from "./pagesForm"

export const PAGES_PAGE_SIZE = 100
const ALL = "all"
const STATUSES = ["draft", "published"] as const
type PageStatus = (typeof STATUSES)[number]

const column = createDataTableColumnHelper<PageListItem>()
const columns = [
  column.accessor("title", { header: m.title(), cell: ({ row }) => row.original.title || "—" }),
  column.accessor("slug", { header: m.slug() }),
  column.accessor("status", {
    header: m.status(),
    cell: ({ row }) => {
      const { status, publishedAt } = row.original
      if (status === "published" && publishedAt && publishedAt > Date.now()) {
        return <ScheduledBadge at={publishedAt} />
      }
      return (
        <StatusBadge color={status === "published" ? "green" : "grey"}>
          {statusLabel(status)}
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
  column.accessor("channelIds", {
    header: m.channel(),
    cell: ({ row }) => (
      <Text size="small" className="text-muted-foreground">
        {row.original.channelIds.join(", ") || "—"}
      </Text>
    ),
  }),
]

/** Content pages of the active channel, newest first. */
export function PagesPage() {
  const pages = useCursorPages(PAGES_PAGE_SIZE)
  const rowLink = useRowLink<PageListItem>((row) => ({
    to: "/pages/$pageId",
    params: { pageId: row.publicId },
  }))
  const { can } = usePermissions()
  const [q, setQ] = useState("")
  const [status, setStatus] = useState<PageStatus | undefined>(undefined)
  const query = useQuery({
    ...rpc.admin.pages.list.queryOptions({
      input: { cursor: pages.cursor, limit: PAGES_PAGE_SIZE, q: q.trim() || undefined, status },
    }),
    placeholderData: keepPreviousData,
  })
  const instance = useDataTable({
    data: query.data?.items ?? [],
    columns,
    getRowId: (row) => row.publicId,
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
    ...rowLink,
  })

  // An empty list offers it itself.
  const empty = query.data?.items.length === 0
  const create = can("pages:write") ? (
    <Link to="/pages/new" className={buttonVariants({ size: "small", variant: "secondary" })}>
      <Plus aria-hidden />
      {m.new_page()}
    </Link>
  ) : null

  return (
    <div className="flex flex-col gap-6">
      <DataTable instance={instance}>
        <DataTableToolbar className="flex-wrap gap-2">
          <Heading level="h2" className="me-auto">
            {m.pages()}
          </Heading>
          <DataTableSearch className="w-64 min-w-0 max-w-full" placeholder={m.search_title()} />
          <Select
            size="small"
            value={status ?? ALL}
            onValueChange={(value) => {
              setStatus(value === ALL ? undefined : (value as PageStatus))
              pages.reset()
            }}
          >
            <SelectTrigger aria-label={m.status_filter()} className="w-36">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value={ALL}>
                <OptionIcon of="all" />
                {m.all_statuses()}
              </SelectItem>
              {STATUSES.map((value) => (
                <SelectItem key={value} value={value}>
                  <OptionIcon of={value} />
                  {statusLabel(value)}
                </SelectItem>
              ))}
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
                icon: FileText,
                action: create,
                heading: m.no_pages(),
                description: m.content_pages_for_the_active_channel_appear_here(),
              },
            }}
          />
        )}
        <DataTablePagination />
      </DataTable>
      <Text size="small" className="text-muted-foreground">
        {m.return_privacy_and_sales_texts_are_written_under()}{" "}
        <Link to="/settings/policies" className="text-link hover:underline">
          {m.settings_policies()}
        </Link>
        .
      </Text>
    </div>
  )
}
