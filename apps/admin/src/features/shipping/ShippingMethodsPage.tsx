import {
  Alert,
  Button,
  createDataTableColumnHelper,
  DataTable,
  DataTablePagination,
  DataTableTable,
  DataTableToolbar,
  Heading,
  useDataTable,
} from "@openmers/ui"
import { keepPreviousData, useQuery } from "@tanstack/react-query"
import { useNavigate } from "@tanstack/react-router"
import { rpc } from "../../lib/api"
import { toApiError } from "../../lib/apiError"
import { usePermissions } from "../../lib/permissions"
import { useCursorPages } from "../../lib/useCursorPages"
import { m } from "../../paraglide/messages.js"
import { ShippingMethodChannelsCell, ShippingZoneCell } from "./ShippingCells"
import { ShippingOptionsCard } from "./ShippingOptionsCard"
import { calculatorLabel } from "./shippingCalculators"
import type { ShippingMethodListItem } from "./shippingForm"

export const SHIPPING_METHODS_PAGE_SIZE = 20

const column = createDataTableColumnHelper<ShippingMethodListItem>()
const columns = [
  column.accessor("name", { header: m.name() }),
  column.accessor("calculatorCode", {
    header: m.calculator(),
    cell: ({ row }) => calculatorLabel(row.original.calculatorCode),
  }),
  column.display({
    id: "zone",
    header: m.zone(),
    cell: ({ row }) => <ShippingZoneCell zoneId={row.original.zoneId} />,
  }),
  column.display({
    id: "channels",
    header: m.channels(),
    cell: ({ row }) => <ShippingMethodChannelsCell publicId={row.original.publicId} />,
  }),
]

export function ShippingMethodsPage() {
  const pages = useCursorPages(SHIPPING_METHODS_PAGE_SIZE)
  const navigate = useNavigate()
  const { can } = usePermissions()
  const query = useQuery({
    ...rpc.admin.shippingMethods.list.queryOptions({
      input: { cursor: pages.cursor, limit: SHIPPING_METHODS_PAGE_SIZE },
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
    onRowClick: (_event, row) =>
      void navigate({
        to: "/settings/shipping/$shippingMethodId",
        params: { shippingMethodId: row.publicId },
      }),
  })

  return (
    <div className="flex flex-col gap-3">
      <DataTable instance={instance}>
        <DataTableToolbar className="flex-wrap gap-2">
          <Heading level="h2">{m.shipping_methods()}</Heading>
          {can("settings:write") ? (
            <Button
              size="small"
              variant="secondary"
              className="ms-auto"
              onClick={() => navigate({ to: "/settings/shipping/new" })}
            >
              {m.new_shipping_method()}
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
                heading: m.no_shipping_methods(),
                description: m.methods_for_the_active_channel_appear_here(),
              },
            }}
          />
        )}
        <DataTablePagination />
      </DataTable>
      <ShippingOptionsCard />
    </div>
  )
}
