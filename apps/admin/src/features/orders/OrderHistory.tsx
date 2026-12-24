import { Alert, Button, Container, Heading, Skeleton, Text } from "@openmers/ui"
import { useIsMutating, useQuery } from "@tanstack/react-query"
import { useEffect, useState } from "react"
import { rpc } from "../../lib/api"
import { toApiError } from "../../lib/apiError"
import { formatDate, formatMoney } from "../../lib/format"
import { OrderMessage } from "./OrderMessage"

const SHORT = 8

const KINDS: Record<string, string> = {
  placed: "Order placed",
  created_by_hand: "Order made in the admin",
  completed: "Order completed",
  cancelled: "Order cancelled",
  amended: "Items changed",
  held: "Shipping put on hold",
  released: "Released from hold",
  address_changed: "Shipping address changed",
  customer_link: "Link to the customer's page made",
  tag_added: "Tag added",
  tag_removed: "Tag removed",
  note: "Note",
  shipment_created: "Shipment created",
  shipment_tracking: "Tracking changed",
  shipment_shipped: "Shipment sent",
  shipment_delivered: "Shipment delivered",
  shipment_cancelled: "Shipment cancelled",
  payment_received: "Payment received",
  payment_authorized: "Payment held on the card",
  payment_captured: "Payment captured",
  payment_released: "Card hold released",
  payment_declined: "Payment declined",
  payment_duplicate: "Paid twice",
  transfer_confirmed: "Bank transfer confirmed",
  refund_settled: "Refunded",
  refund_pending: "Refund started",
  refund_failed: "Refund failed",
  refund_unknown: "Refund not confirmed yet",
  return_requested: "Return requested",
  return_approved: "Return approved",
  return_received: "Return received",
  return_rejected: "Return rejected",
  message_sent: "sent",
  message_failed: "could not be delivered",
  message_skipped: "not sent, no service is set up",
}

// an order the customer collects goes through the same steps
const PICKUP_KINDS: Record<string, string> = {
  shipment_created: "Packed for pickup",
  shipment_shipped: "Ready for pickup",
  shipment_delivered: "Picked up",
}

const MESSAGE = { email: "E-mail", sms: "SMS" }
const WHO = { admin: "Staff", customer: "Customer", app: "App", apiKey: "API key", agent: "Agent" }

/** What happened to the order and who did it, newest first. */
export function OrderHistory({
  orderId,
  currency,
  pickup = false,
}: {
  orderId: string
  currency: string
  pickup?: boolean
}) {
  const [all, setAll] = useState(false)
  const { data, error, refetch } = useQuery(
    rpc.admin.orders.history.queryOptions({ input: { id: orderId } }),
  )
  // anything done on this screen adds an entry
  const working = useIsMutating() > 0
  useEffect(() => (working ? () => void refetch() : undefined), [working, refetch])
  if (error) return <Alert variant="error">{toApiError(error).message}</Alert>
  if (!data) return <Skeleton className="h-24 w-full" />

  const items = all ? data.items : data.items.slice(0, SHORT)
  return (
    <Container className="flex flex-col items-start gap-3">
      <Heading level="h3">History</Heading>
      <ol className="flex w-full flex-col gap-3">
        {items.map((item) => (
          <li key={item.id} className="flex flex-col border-border border-l-2 pl-3">
            <Text size="small" weight="plus">
              {item.message ? `${MESSAGE[item.message.channel]} ` : null}
              {(pickup && PICKUP_KINDS[item.kind]) || (KINDS[item.kind] ?? item.kind)}
              {item.amount === null ? "" : `: ${formatMoney(item.amount, currency)}`}
            </Text>
            {item.text ? (
              <Text size="small" className="whitespace-pre-line break-words">
                {item.text}
              </Text>
            ) : null}
            {item.message ? <OrderMessage orderId={orderId} message={item.message} /> : null}
            <Text size="small" className="text-muted-foreground">
              {formatDate(item.at)}
              {item.by ? ` · ${item.by.name ?? WHO[item.by.type]}` : ""}
            </Text>
          </li>
        ))}
      </ol>
      {data.items.length > SHORT ? (
        <Button type="button" size="small" variant="secondary" onClick={() => setAll(!all)}>
          {all ? "Show less" : `Show all (${data.items.length})`}
        </Button>
      ) : null}
    </Container>
  )
}
