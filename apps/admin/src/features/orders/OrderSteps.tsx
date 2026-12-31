import {
  Alert,
  Badge,
  Container,
  Heading,
  SkeletonCard,
  Table,
  TableBody,
  TableCell,
  TableHeader,
  TableHeaderCell,
  TableRow,
  Text,
} from "@openmers/ui"
import { useQuery } from "@tanstack/react-query"
import { rpc } from "../../lib/api"
import { toApiError } from "../../lib/apiError"
import { formatDate } from "../../lib/format"
import { statusLabel } from "../../lib/statusLabel"
import { m } from "../../paraglide/messages.js"

type StepStatus = "pending" | "sending" | "sent" | "failed" | "dead"

const STATUS_COLOR: Record<StepStatus, "green" | "red" | "blue" | "orange" | "grey"> = {
  pending: "blue",
  sending: "orange",
  sent: "green",
  failed: "red",
  dead: "red",
}

// Outbox events that can name an order; anything else shows the raw topic.
const TOPIC_LABELS: Record<string, string> = {
  "order.created": m.order_created_2(),
  "order.placed": m.order_placed(),
  "order.fulfilled": m.order_fulfilled(),
  "order.completed": m.order_completed(),
  "invoice.issue": m.issue_invoice(),
  "notify.send": m.send_notification(),
  "fulfillment.shipped": m.fulfillment_shipped(),
  "fulfillment.delivered": m.fulfillment_delivered(),
  "payment.duplicate": m.duplicate_payment(),
  "refund.settled": m.refund_settled(),
  "refund.failed": m.refund_failed(),
  "return.requested": m.return_requested(),
  "return.approved": m.return_approved(),
  "return.shipment_updated": m.return_details_sent(),
  "return.rejected": m.return_rejected(),
  "return.refund_requested": m.return_refund_requested(),
}

const topicLabel = (topic: string) =>
  (Object.hasOwn(TOPIC_LABELS, topic) && TOPIC_LABELS[topic]) || topic

/** Read-only outbox steps (invoice, label, notification) of one order; no payload bodies. */
export function OrderSteps({ orderId }: { orderId: string }) {
  const query = useQuery(rpc.admin.orders.steps.queryOptions({ input: { id: orderId } }))
  if (query.error) return <Alert variant="error">{toApiError(query.error).message}</Alert>
  if (!query.data) return <SkeletonCard className="h-24" />

  const { items } = query.data
  return (
    <Container className="flex flex-col gap-3">
      <Heading level="h3">{m.steps()}</Heading>
      {items.length === 0 ? (
        <Text size="small" className="text-muted-foreground">
          {m.no_outbox_steps_for_this_order_yet()}
        </Text>
      ) : (
        <Table>
          <TableHeader>
            <TableRow>
              <TableHeaderCell>{m.topic()}</TableHeaderCell>
              <TableHeaderCell>{m.status()}</TableHeaderCell>
              <TableHeaderCell className="text-end">{m.attempts()}</TableHeaderCell>
              <TableHeaderCell>{m.last_error()}</TableHeaderCell>
              <TableHeaderCell>{m.updated()}</TableHeaderCell>
            </TableRow>
          </TableHeader>
          <TableBody>
            {items.map((step) => (
              <TableRow key={step.id}>
                <TableCell>{topicLabel(step.topic)}</TableCell>
                <TableCell>
                  <Badge color={STATUS_COLOR[step.status]}>{statusLabel(step.status)}</Badge>
                </TableCell>
                <TableCell className="text-end tabular-nums">{step.attempts}</TableCell>
                <TableCell>
                  <Text size="small" className="text-muted-foreground">
                    {step.lastError ?? "-"}
                  </Text>
                </TableCell>
                <TableCell>
                  <Text size="small" className="text-muted-foreground">
                    {formatDate(step.updatedAt)}
                  </Text>
                </TableCell>
              </TableRow>
            ))}
          </TableBody>
        </Table>
      )}
    </Container>
  )
}
