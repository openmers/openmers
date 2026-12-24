import {
  Alert,
  Button,
  createDataTableColumnHelper,
  DataTable,
  DataTablePagination,
  DataTableTable,
  DataTableToolbar,
  Heading,
  Hint,
  toast,
  useDataTable,
} from "@openmers/ui"
import { keepPreviousData, useMutation, useQuery, useQueryClient } from "@tanstack/react-query"
import { rpc } from "../../lib/api"
import { toApiError } from "../../lib/apiError"
import { formatDate, formatMoney } from "../../lib/format"
import { usePermissions } from "../../lib/permissions"
import { useCursorPages } from "../../lib/useCursorPages"

const PAGE_SIZE = 20

type Row = {
  cartId: string
  email: string | null
  itemCount: number
  total: number
  currency: string
  updatedAt: number
  reminderSentAt: number | null
  canRemind: boolean
  lines: { name: string; quantity: number }[]
}

const column = createDataTableColumnHelper<Row>()
const columns = [
  column.accessor("updatedAt", {
    header: "Last activity",
    cell: ({ row }) => formatDate(row.original.updatedAt),
  }),
  column.accessor("email", {
    header: "E-mail",
    cell: ({ row }) => row.original.email ?? "Guest",
  }),
  column.accessor("lines", {
    header: "Products",
    cell: ({ row }) => (
      <span className="block max-w-80 whitespace-normal">
        {row.original.lines.map((line) => `${line.name} × ${line.quantity}`).join(", ")}
      </span>
    ),
  }),
  column.accessor("total", {
    header: "Total",
    cell: ({ row }) => formatMoney(row.original.total, row.original.currency),
  }),
  column.accessor("reminderSentAt", {
    header: "Reminder",
    cell: ({ row }) =>
      row.original.reminderSentAt === null ? "Not sent" : formatDate(row.original.reminderSentAt),
  }),
]
const remindColumn = column.display({
  id: "remind",
  cell: ({ row }) => <RemindButton cart={row.original} />,
})
const columnsWithRemind = [...columns, remindColumn]

/** Shown when the customer may be written to; the server checks it again. */
function RemindButton({ cart }: { cart: Row }) {
  const queryClient = useQueryClient()
  const remind = useMutation({
    mutationFn: () => rpc.admin.carts.remind({ cartId: cart.cartId }),
    onSuccess: () => toast.success("Reminder sent"),
    onError: (error) => toast.error(toApiError(error).message),
    onSettled: () => queryClient.invalidateQueries({ queryKey: rpc.admin.carts.key() }),
  })
  if (!cart.canRemind) return null
  return (
    <Button
      type="button"
      size="small"
      variant="secondary"
      isLoading={remind.isPending}
      onClick={() => remind.mutate()}
    >
      Send reminder
    </Button>
  )
}

/** The channel's abandoned carts (idle for the reminder delay), each with a reminder to send. */
export function AbandonedCartsPage() {
  const pages = useCursorPages(PAGE_SIZE)
  const { can } = usePermissions()
  const query = useQuery({
    ...rpc.admin.carts.abandonedList.queryOptions({
      input: { cursor: pages.cursor, limit: PAGE_SIZE },
    }),
    placeholderData: keepPreviousData,
  })
  const instance = useDataTable({
    data: query.data?.items ?? [],
    columns: can("customers:write") ? columnsWithRemind : columns,
    getRowId: (row) => row.cartId,
    isLoading: query.isPending,
    pagination: pages.pagination(query.data?.nextCursor),
    hasNextPage: Boolean(query.data?.nextCursor),
  })

  return (
    <DataTable instance={instance} className="rounded-lg bg-card shadow-elevation-card-rest">
      <DataTableToolbar className="gap-2">
        <div>
          <Heading level="h2">Abandoned carts</Heading>
          <Hint>A reminder can go to signed-in customers who allowed marketing e-mail.</Hint>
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
              heading: "No abandoned carts",
              description: "Carts left idle past the reminder delay appear here.",
            },
          }}
        />
      )}
      <DataTablePagination />
    </DataTable>
  )
}
