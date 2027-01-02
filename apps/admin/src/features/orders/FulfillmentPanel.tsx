import {
  Alert,
  Button,
  Container,
  Heading,
  Prompt,
  PromptAction,
  PromptCancel,
  PromptContent,
  PromptDescription,
  PromptFooter,
  PromptHeader,
  PromptTitle,
  SkeletonCard,
  Table,
  TableBody,
  TableCell,
  TableHeader,
  TableHeaderCell,
  TableRow,
  Text,
  toast,
} from "@openmers/ui"
import { Pencil } from "@openmers/ui/icons"
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query"
import { useMemo, useState } from "react"
import { FulfillmentBadge } from "../../components/OrderBadges"
import { rpc } from "../../lib/api"
import { toApiError } from "../../lib/apiError"
import { usePermissions } from "../../lib/permissions"
import { m } from "../../paraglide/messages.js"
import { CreateShipmentDialog } from "./CreateShipmentDialog"
import { type Parcel, TrackingDialog } from "./TrackingDialog"

/** The same steps under another name: the customer gets a "ready" mail instead of "shipped". */
const PICKUP_STATES: Record<string, string> = { shipped: "ready", delivered: "picked_up" }

type Line = { id: string; name: string; shippableQuantity: number }

/** Shipments of one order: list, create, and the state buttons; writes need `orders:write`. */
export function FulfillmentPanel({
  orderId,
  lines,
  onHold = false,
  pickup = null,
}: {
  orderId: string
  lines: Line[]
  onHold?: boolean
  /** Where the customer collects the order; it is never sent. */
  pickup?: string | null
}) {
  const queryClient = useQueryClient()
  const { can } = usePermissions()
  const canWrite = can("orders:write")
  const toShip = useMemo(
    () =>
      lines
        .filter((line) => line.shippableQuantity > 0)
        .map((line) => ({ id: line.id, name: line.name, quantity: line.shippableQuantity })),
    [lines],
  )
  const query = useQuery(rpc.admin.fulfillments.list.queryOptions({ input: { orderId } }))
  const [open, setOpen] = useState(false)
  const [editing, setEditing] = useState<Parcel | null>(null)
  const [cancelId, setCancelId] = useState<string | null>(null)

  const invalidate = () => {
    void queryClient.invalidateQueries({
      queryKey: rpc.admin.fulfillments.list.key({ input: { orderId } }),
    })
    void queryClient.invalidateQueries({
      queryKey: rpc.admin.orders.get.key({ input: { id: orderId } }),
    })
  }

  const action = useMutation({
    mutationFn: async (input: { kind: "shipped" | "delivered" | "cancel"; id: string }) => {
      if (input.kind === "shipped") return rpc.admin.fulfillments.markShipped({ id: input.id })
      if (input.kind === "delivered") return rpc.admin.fulfillments.markDelivered({ id: input.id })
      return rpc.admin.fulfillments.cancel({ id: input.id })
    },
    onSuccess: () => {
      toast.success(m.shipment_updated())
      setCancelId(null)
      invalidate()
    },
    onError: (error) => toast.error(toApiError(error).message),
  })

  if (query.error) return <Alert variant="error">{toApiError(query.error).message}</Alert>
  if (!query.data) return <SkeletonCard className="h-24" />

  return (
    <Container className="flex flex-col gap-3">
      <div className="flex items-center justify-between gap-3">
        <Heading level="h3">{pickup ? m.pickup_at({ pickup }) : m.shipments()}</Heading>
        {canWrite && !onHold && toShip.length > 0 ? (
          <Button type="button" size="small" onClick={() => setOpen(true)}>
            {pickup ? m.prepare_for_pickup() : m.create_shipment()}
          </Button>
        ) : null}
      </div>

      {query.data.items.length === 0 ? (
        <Text size="small" className="text-muted-foreground">
          {pickup ? m.nothing_is_prepared_yet() : m.no_shipments_yet()}
        </Text>
      ) : (
        <Table>
          <TableHeader>
            <TableRow>
              <TableHeaderCell>{m.state()}</TableHeaderCell>
              <TableHeaderCell>{m.carrier()}</TableHeaderCell>
              <TableHeaderCell>{m.tracking()}</TableHeaderCell>
              <TableHeaderCell className="text-end">{m.actions()}</TableHeaderCell>
            </TableRow>
          </TableHeader>
          <TableBody>
            {query.data.items.map((item) => (
              <TableRow key={item.id}>
                <TableCell>
                  <FulfillmentBadge
                    status={pickup ? (PICKUP_STATES[item.state] ?? item.state) : item.state}
                  />
                </TableCell>
                <TableCell>{item.carrier ?? "-"}</TableCell>
                <TableCell>{item.trackingNumber ?? "-"}</TableCell>
                <TableCell className="text-end">
                  <div className="flex justify-end gap-2">
                    {canWrite && item.state === "pending" ? (
                      <Button
                        type="button"
                        size="small"
                        variant="secondary"
                        onClick={() => action.mutate({ kind: "shipped", id: item.id })}
                      >
                        {pickup ? m.mark_ready() : m.mark_shipped()}
                      </Button>
                    ) : null}
                    {canWrite && !pickup && item.state === "shipped" ? (
                      <Button
                        type="button"
                        size="small"
                        variant="secondary"
                        onClick={() => setEditing(item)}
                      >
                        <Pencil aria-hidden />
                        {m.edit_tracking()}
                      </Button>
                    ) : null}
                    {canWrite && item.state === "shipped" ? (
                      <Button
                        type="button"
                        size="small"
                        onClick={() => action.mutate({ kind: "delivered", id: item.id })}
                      >
                        {pickup ? m.mark_picked_up() : m.mark_delivered()}
                      </Button>
                    ) : null}
                    {canWrite && item.state === "pending" ? (
                      <Button
                        type="button"
                        size="small"
                        variant="danger"
                        onClick={() => setCancelId(item.id)}
                      >
                        {m.cancel_shipment_2()}
                      </Button>
                    ) : null}
                  </div>
                </TableCell>
              </TableRow>
            ))}
          </TableBody>
        </Table>
      )}

      <CreateShipmentDialog
        open={open}
        onOpenChange={setOpen}
        orderId={orderId}
        lines={toShip}
        pickup={pickup !== null}
        onCreated={invalidate}
      />

      {editing ? (
        <TrackingDialog
          parcel={editing}
          onClose={() => setEditing(null)}
          onSaved={() => {
            setEditing(null)
            invalidate()
          }}
        />
      ) : null}

      <Prompt open={cancelId !== null} onOpenChange={(value) => !value && setCancelId(null)}>
        <PromptContent>
          <PromptHeader>
            <PromptTitle>{m.cancel_shipment()}</PromptTitle>
            <PromptDescription>{m.the_committed_stock_is_put_back_on_hand()}</PromptDescription>
          </PromptHeader>
          <PromptFooter>
            <PromptCancel disabled={action.isPending}>{m.keep_2()}</PromptCancel>
            <PromptAction
              isLoading={action.isPending}
              onClick={() => cancelId && action.mutate({ kind: "cancel", id: cancelId })}
            >
              {m.cancel_shipment_2()}
            </PromptAction>
          </PromptFooter>
        </PromptContent>
      </Prompt>
    </Container>
  )
}
