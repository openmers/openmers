import { Alert, Badge, Container, Heading, SkeletonCard, Text } from "@openmers/ui"
import { useQuery } from "@tanstack/react-query"
import { Link } from "@tanstack/react-router"
import { rpc } from "../../lib/api"
import { toApiError } from "../../lib/apiError"
import { formatDate } from "../../lib/format"
import { usePermissions } from "../../lib/permissions"
import { m } from "../../paraglide/messages.js"
import { usePageTitle } from "../shell/usePageTitle"
import { ReceiveLines } from "./ReceiveLines"
import { StockOrderActions } from "./StockOrderActions"
import { StockOrderEdit } from "./StockOrderEdit"
import { statusLabel, words } from "./stockOrderForm"

/** One transfer or purchase order: its lines, what arrived and the next step. */
export function StockOrderPage({ id }: { id: string }) {
  const { can } = usePermissions()
  const query = useQuery(rpc.admin.stockOrders.get.queryOptions({ input: { id } }))
  usePageTitle(query.data?.number)
  if (query.error) return <Alert variant="error">{toApiError(query.error).message}</Alert>
  const order = query.data
  if (!order) return <SkeletonCard className="h-40" />
  const text = words[order.kind]
  const canWrite = can("stock:write")
  const done = order.items.reduce((sum, item) => sum + item.received + item.rejected, 0)
  const from = order.source ?? order.supplier

  return (
    <div className="flex flex-col gap-3">
      <Container className="flex flex-col gap-4">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div className="flex flex-col gap-1">
            <Link to={text.path} className="text-sm font-medium hover:underline">
              ← {text.title}
            </Link>
            <div className="flex items-center gap-2">
              <Heading level="h2">{order.number}</Heading>
              <Badge>{statusLabel(order.kind, { status: order.status, done })}</Badge>
            </div>
            <Text size="small" className="text-muted-foreground">
              {from
                ? `${from.name} → ${order.location.name}`
                : m.to_3({ name: order.location.name })}
              {order.sentAt ? m.sent_3({ sentAt: formatDate(order.sentAt) }) : ""}
              {order.finishedAt ? m.finished({ finishedAt: formatDate(order.finishedAt) }) : ""}
            </Text>
          </div>
          {canWrite ? <StockOrderActions order={order} /> : null}
        </div>
        {/* a new version starts with fresh inputs */}
        {order.status === "draft" ? null : (
          <ReceiveLines key={order.version} order={order} canWrite={canWrite} />
        )}
      </Container>
      <Container>
        <StockOrderEdit key={order.version} order={order} canWrite={canWrite} />
      </Container>
    </div>
  )
}
