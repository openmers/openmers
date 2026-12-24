import { Alert, Button, Container, Heading, Skeleton, Text } from "@openmers/ui"
import { useIsMutating, useQuery } from "@tanstack/react-query"
import { useEffect, useState } from "react"
import { rpc } from "../../lib/api"
import { toApiError } from "../../lib/apiError"
import { formatDate, formatMoney } from "../../lib/format"
import { m } from "../../paraglide/messages.js"
import { OrderMessage } from "./OrderMessage"

const SHORT = 8

const KINDS: Record<string, string> = {
  placed: m.order_placed(),
  created_by_hand: m.order_made_in_the_admin(),
  completed: m.order_completed(),
  cancelled: m.order_cancelled(),
  amended: m.items_changed(),
  held: m.shipping_put_on_hold(),
  released: m.released_from_hold(),
  address_changed: m.shipping_address_changed(),
  customer_link: m.link_to_the_customers_page_made(),
  tag_added: m.tag_added(),
  tag_removed: m.tag_removed(),
  note: m.note(),
  shipment_created: m.shipment_created(),
  shipment_tracking: m.tracking_changed(),
  shipment_shipped: m.shipment_sent(),
  shipment_delivered: m.shipment_delivered(),
  shipment_cancelled: m.shipment_cancelled(),
  payment_received: m.payment_received(),
  payment_authorized: m.payment_held_on_the_card(),
  payment_captured: m.payment_captured(),
  payment_released: m.card_hold_released(),
  payment_declined: m.payment_declined(),
  payment_duplicate: m.paid_twice(),
  transfer_confirmed: m.bank_transfer_confirmed(),
  refund_settled: m.refunded(),
  refund_pending: m.refund_started(),
  refund_failed: m.refund_failed(),
  refund_unknown: m.refund_not_confirmed_yet(),
  return_requested: m.return_requested(),
  return_approved: m.return_approved(),
  return_received: m.return_received_2(),
  return_rejected: m.return_rejected(),
  message_sent: "sent",
  message_failed: m.could_not_be_delivered(),
  message_skipped: m.not_sent_no_service_is_set_up(),
}

// an order the customer collects goes through the same steps
const PICKUP_KINDS: Record<string, string> = {
  shipment_created: m.packed_for_pickup(),
  shipment_shipped: m.ready_for_pickup(),
  shipment_delivered: m.picked_up(),
}

const MESSAGE = { email: m.e_mail_channel(), sms: "SMS" }
const WHO = {
  admin: m.staff(),
  customer: m.customer(),
  app: m.app(),
  apiKey: m.api_key(),
  agent: m.agent(),
}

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
      <Heading level="h3">{m.history()}</Heading>
      <ol className="flex w-full flex-col gap-3">
        {items.map((item) => (
          <li key={item.id} className="flex flex-col border-border border-s-2 ps-3">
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
          {all ? m.show_less() : m.show_all({ count: data.items.length })}
        </Button>
      ) : null}
    </Container>
  )
}
