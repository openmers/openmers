import {
  Alert,
  Button,
  Container,
  createDataTableColumnHelper,
  DataTable,
  DataTablePagination,
  DataTableTable,
  DataTableToolbar,
  FocusModal,
  FocusModalBody,
  FocusModalClose,
  FocusModalContent,
  FocusModalDescription,
  FocusModalFooter,
  FocusModalHeader,
  FocusModalTitle,
  Tabs,
  TabsList,
  TabsTrigger,
  toast,
  useDataTable,
} from "@openmers/ui"
import { Lock, RefreshCw, Send } from "@openmers/ui/icons"
import { keepPreviousData, useMutation, useQuery, useQueryClient } from "@tanstack/react-query"
import { useState } from "react"
import { EmptyCard, SettingsPage } from "../../components/SettingsPage"
import { rpc } from "../../lib/api"
import { toApiError } from "../../lib/apiError"
import { formatDate } from "../../lib/format"
import { usePermissions } from "../../lib/permissions"
import { statusLabel } from "../../lib/statusLabel"
import { lower } from "../../lib/text"
import { useCursorPages } from "../../lib/useCursorPages"
import { m } from "../../paraglide/messages.js"

export const OUTBOX_PAGE_SIZE = 20

type OutboxStatus = "pending" | "failed" | "dead"

const STATUSES: { value: OutboxStatus; label: string }[] = [
  { value: "pending", label: m.pending() },
  { value: "failed", label: m.failed_2() },
  { value: "dead", label: m.dead() },
]

type Row = {
  id: string
  kind: string
  topic: string
  status: OutboxStatus
  attempts: number
  lastError: string | null
  nextAttemptAt: number
  updatedAt: number
}

const column = createDataTableColumnHelper<Row>()
const columns = [
  column.accessor("kind", { header: m.kind() }),
  column.accessor("topic", { header: m.topic() }),
  column.accessor("status", {
    header: m.status(),
    cell: ({ row }) => <span className="capitalize">{statusLabel(row.original.status)}</span>,
  }),
  column.accessor("attempts", {
    header: m.attempts(),
    cell: ({ row }) => <span className="tabular-nums">{row.original.attempts}</span>,
  }),
  column.accessor("lastError", {
    header: m.last_error(),
    cell: ({ row }) => row.original.lastError ?? "-",
  }),
  column.accessor("updatedAt", {
    header: m.updated(),
    cell: ({ row }) => formatDate(row.original.updatedAt),
  }),
  column.display({
    id: "actions",
    header: "",
    cell: ({ row }) => <RequeueAction row={row.original} />,
  }),
]

function RequeueAction({ row }: { row: Row }) {
  const [open, setOpen] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const queryClient = useQueryClient()
  const { canGlobal } = usePermissions()
  const requeue = useMutation({
    mutationFn: () => rpc.admin.outbox.requeue({ id: row.id }),
    onSuccess: () => {
      toast.success(m.job_requeued())
      void queryClient.invalidateQueries({ queryKey: rpc.admin.outbox.key() })
      setOpen(false)
    },
    onError: (failure) => setError(toApiError(failure).message),
  })

  if (!canGlobal("outbox:write") || row.status !== "dead") return null

  return (
    <>
      <Button
        type="button"
        size="small"
        variant="secondary"
        onClick={() => {
          setError(null)
          setOpen(true)
        }}
      >
        <RefreshCw aria-hidden />
        {m.requeue()}
      </Button>
      <FocusModal open={open} onOpenChange={setOpen}>
        <FocusModalContent>
          <FocusModalHeader>
            <FocusModalTitle>{m.requeue_dead_job()}</FocusModalTitle>
          </FocusModalHeader>
          <FocusModalBody>
            <FocusModalDescription>
              {m.this_puts_the_job_back_in_the_queue({ kind: row.kind, topic: row.topic })}
            </FocusModalDescription>
            {error ? (
              <Alert variant="error" className="mt-3">
                {error}
              </Alert>
            ) : null}
          </FocusModalBody>
          <FocusModalFooter>
            <FocusModalClose asChild>
              <Button type="button" variant="secondary" disabled={requeue.isPending}>
                {m.cancel()}
              </Button>
            </FocusModalClose>
            <Button type="button" isLoading={requeue.isPending} onClick={() => requeue.mutate()}>
              <RefreshCw aria-hidden />
              {m.requeue()}
            </Button>
          </FocusModalFooter>
        </FocusModalContent>
      </FocusModal>
    </>
  )
}

/** Settings → Outbox: pending, failed and dead jobs for the active channel, without payload bodies. */
export function OutboxPage() {
  const { canGlobal } = usePermissions()
  // One queue for the whole installation: a channel-bound admin cannot read or requeue its rows.
  const canRead = canGlobal("outbox:read")
  const pages = useCursorPages(OUTBOX_PAGE_SIZE)
  const [status, setStatus] = useState<OutboxStatus>("dead")
  const query = useQuery({
    ...rpc.admin.outbox.list.queryOptions({
      input: { cursor: pages.cursor, limit: OUTBOX_PAGE_SIZE, status },
    }),
    enabled: canRead,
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

  if (!canRead) {
    return (
      <SettingsPage title={m.outbox()}>
        <EmptyCard icon={Lock} title={m.requires_access_to_all_channels()} />
      </SettingsPage>
    )
  }

  return (
    <SettingsPage title={m.outbox()}>
      <Container>
        <DataTable instance={instance}>
          <DataTableToolbar className="gap-2">
            <Tabs
              value={status}
              onValueChange={(value) => {
                setStatus(value as OutboxStatus)
                pages.reset()
              }}
              className="ms-auto"
            >
              <TabsList>
                {STATUSES.map((option) => (
                  <TabsTrigger key={option.value} value={option.value}>
                    {option.label}
                  </TabsTrigger>
                ))}
              </TabsList>
            </Tabs>
          </DataTableToolbar>
          {query.error ? (
            <Alert variant="error">{toApiError(query.error).message}</Alert>
          ) : (
            <DataTableTable
              emptyState={{
                empty: {
                  icon: Send,
                  heading: m.no_jobs({ status: lower(statusLabel(status)) }),
                  description: m.outbox_jobs_appear_here(),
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
