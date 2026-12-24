import {
  Alert,
  Button,
  createDataTableColumnHelper,
  DataTable,
  DataTablePagination,
  DataTableTable,
  DataTableToolbar,
  Heading,
  StatusBadge,
  useDataTable,
} from "@openmers/ui"
import { keepPreviousData, useQuery } from "@tanstack/react-query"
import { useNavigate } from "@tanstack/react-router"
import { rpc } from "../../lib/api"
import { toApiError } from "../../lib/apiError"
import { usePermissions } from "../../lib/permissions"
import { useCursorPages } from "../../lib/useCursorPages"
import { m } from "../../paraglide/messages.js"
import { PaymentMethodChannelsCell } from "./PaymentCells"
import { findHandler, usePaymentHandlers } from "./paymentHandlers"
import type { PaymentMethodListItem } from "./paymentsForm"

export const PAYMENT_METHODS_PAGE_SIZE = 20

function HandlerCell({ code }: { code: string }) {
  const { data = [] } = usePaymentHandlers()
  return findHandler(data, code)?.label ?? code
}

const column = createDataTableColumnHelper<PaymentMethodListItem>()
const columns = [
  column.accessor("name", { header: m.name() }),
  column.accessor("code", { header: m.code() }),
  column.accessor("handlerCode", {
    header: m.handler(),
    cell: ({ row }) => <HandlerCell code={row.original.handlerCode} />,
  }),
  column.accessor("enabled", {
    header: m.enabled(),
    cell: ({ row }) => (
      <StatusBadge color={row.original.enabled ? "green" : "grey"}>
        {row.original.enabled ? m.enabled() : m.disabled()}
      </StatusBadge>
    ),
  }),
  column.accessor("position", { header: m.position() }),
  column.display({
    id: "channels",
    header: m.channels(),
    cell: ({ row }) => <PaymentMethodChannelsCell code={row.original.code} />,
  }),
]

export function PaymentMethodsPage() {
  const pages = useCursorPages(PAYMENT_METHODS_PAGE_SIZE)
  const navigate = useNavigate()
  const { can } = usePermissions()
  const query = useQuery({
    ...rpc.admin.paymentMethods.list.queryOptions({
      input: { cursor: pages.cursor, limit: PAYMENT_METHODS_PAGE_SIZE },
    }),
    placeholderData: keepPreviousData,
  })
  const instance = useDataTable({
    data: query.data?.items ?? [],
    columns,
    getRowId: (row) => row.code,
    isLoading: query.isPending,
    pagination: pages.pagination(query.data?.nextCursor),
    hasNextPage: Boolean(query.data?.nextCursor),
    onRowClick: (_event, row) =>
      void navigate({
        to: "/settings/payments/$paymentMethodCode",
        params: { paymentMethodCode: row.code },
      }),
  })

  return (
    <DataTable instance={instance}>
      <DataTableToolbar className="flex-wrap gap-2">
        <Heading level="h2">{m.payment_methods()}</Heading>
        {can("settings:write") ? (
          <Button
            size="small"
            variant="secondary"
            className="ms-auto"
            onClick={() => navigate({ to: "/settings/payments/new" })}
          >
            {m.new_payment_method()}
          </Button>
        ) : null}
      </DataTableToolbar>
      {query.error ? (
        <Alert variant="error" className="m-6">
          {toApiError(query.error).message}
        </Alert>
      ) : (
        <DataTableTable
          emptyState={{
            empty: {
              heading: m.no_payment_methods(),
              description: m.methods_for_the_active_channel_appear_here(),
            },
          }}
        />
      )}
      <DataTablePagination />
    </DataTable>
  )
}
