import {
  Alert,
  DataTable,
  DataTableCommandBar,
  DataTablePagination,
  type DataTableRowSelectionState,
  DataTableSearch,
  DataTableTable,
  DataTableToolbar,
  Heading,
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
  toast,
  useDataTable,
} from "@openmers/ui"
import { Star } from "@openmers/ui/icons"
import { keepPreviousData, useMutation, useQuery, useQueryClient } from "@tanstack/react-query"
import { useState } from "react"
import { RpcError, rpc } from "../../lib/api"
import { apiErrorCode, toApiError } from "../../lib/apiError"
import { usePermissions } from "../../lib/permissions"
import { lower } from "../../lib/text"
import { useCursorPages } from "../../lib/useCursorPages"
import { m } from "../../paraglide/messages.js"
import { ReviewRatingSelect } from "./ReviewRatingSelect"
import {
  columns,
  command,
  FILTERS,
  type ReviewStatus,
  STATUS_LABELS,
  selectableColumns,
} from "./reviewQueueColumns"

export const REVIEWS_PAGE_SIZE = 20

/** Cursor-paged moderation queue of the reviews built-in app, newest first. */
export function ReviewQueue() {
  const pages = useCursorPages(REVIEWS_PAGE_SIZE)
  const [status, setStatus] = useState<ReviewStatus>("pending")
  const [rating, setRating] = useState<number | undefined>()
  const [q, setQ] = useState("")
  const [selection, setSelection] = useState<DataTableRowSelectionState>({})
  const refilter = () => {
    setSelection({})
    pages.reset()
  }
  const canModerate = usePermissions().can("reviews:moderate")
  const queryClient = useQueryClient()
  const moderateMany = useMutation({
    mutationFn: (next: "approved" | "rejected") =>
      rpc.admin.reviews.moderateMany({ ids: Object.keys(selection), status: next }),
    onSuccess: (result) => {
      toast.success(m.reviews_updated({ count: result.changed }))
      setSelection({})
      void queryClient.invalidateQueries({ queryKey: rpc.admin.reviews.list.key() })
    },
    onError: (error) => toast.error(toApiError(error).message),
  })
  const query = useQuery({
    ...rpc.admin.reviews.list.queryOptions({
      input: {
        cursor: pages.cursor,
        limit: REVIEWS_PAGE_SIZE,
        status,
        rating,
        q: q.trim() || undefined,
      },
    }),
    placeholderData: keepPreviousData,
  })
  const isNotFound =
    query.error instanceof RpcError
      ? query.error.status === 404
      : apiErrorCode(query.error) === "NOT_FOUND"
  const settings = useQuery({
    ...rpc.admin.reviews.settings.get.queryOptions(),
    enabled: isNotFound,
  })
  const reviewsOff = isNotFound && settings.data?.enabled === false
  const instance = useDataTable({
    data: query.data?.items ?? [],
    columns: canModerate ? selectableColumns : columns,
    getRowId: (row) => row.id,
    isLoading: query.isPending,
    pagination: pages.pagination(query.data?.nextCursor),
    hasNextPage: Boolean(query.data?.nextCursor),
    search: {
      state: q,
      onSearchChange: (next) => {
        setQ(next)
        refilter()
      },
    },
    rowSelection: canModerate
      ? { state: selection, onRowSelectionChange: setSelection, enableRowSelection: true }
      : undefined,
    commands: canModerate
      ? [
          command({
            label: m.approve_selected(),
            shortcut: "a",
            action: () => moderateMany.mutate("approved"),
          }),
          command({
            label: m.reject_selected(),
            shortcut: "r",
            action: () => moderateMany.mutate("rejected"),
          }),
        ]
      : undefined,
  })

  return (
    <DataTable instance={instance}>
      <DataTableToolbar className="flex-wrap gap-2">
        <Heading level="h3" className="me-auto">
          {m.moderation_queue()}
        </Heading>
        <DataTableSearch
          className="w-64 min-w-0 max-w-full"
          placeholder={m.search_product_title_or_text()}
        />
        <ReviewRatingSelect
          value={rating}
          onChange={(next) => {
            setRating(next)
            refilter()
          }}
        />
        <Select
          size="small"
          value={status}
          onValueChange={(value) => {
            setStatus(value as ReviewStatus)
            refilter()
          }}
        >
          <SelectTrigger aria-label={m.status_filter()} className="w-36">
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            {FILTERS.map((value) => (
              <SelectItem key={value} value={value}>
                {STATUS_LABELS[value]}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
      </DataTableToolbar>
      {query.error ? (
        <Alert variant="error" className="m-6">
          {reviewsOff
            ? m.reviews_are_turned_off_turn_them_on_above()
            : toApiError(query.error).message}
        </Alert>
      ) : (
        <DataTableTable
          emptyState={{
            empty: {
              icon: Star,
              heading: m.no_reviews({ status: lower(STATUS_LABELS[status]) }),
              description: m.product_reviews_appear_here(),
            },
          }}
        />
      )}
      <DataTablePagination />
      <DataTableCommandBar selectedLabel={(count) => m.selected({ count })} />
    </DataTable>
  )
}
