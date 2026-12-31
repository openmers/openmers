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
import { Link } from "@tanstack/react-router"
import { FulfillmentBadge, PaymentBadge } from "../../components/OrderBadges"
import { rpc } from "../../lib/api"
import { toApiError } from "../../lib/apiError"
import { formatDate, formatMoney } from "../../lib/format"
import { usePermissions } from "../../lib/permissions"
import { statusLabel } from "../../lib/statusLabel"
import { m } from "../../paraglide/messages.js"
import { RecordFieldsCard } from "../customFields/RecordFieldsCard"
import { PageColumns } from "../shell/PageColumns"
import { PageContainer } from "../shell/PageContainer"
import { usePageTitle } from "../shell/usePageTitle"
import { DocumentsSection } from "./DocumentsSection"
import { DownloadsSection } from "./DownloadsSection"
import { EditItemsPanel } from "./EditItemsPanel"
import { FulfillmentPanel } from "./FulfillmentPanel"
import { MethodMismatchAlert } from "./MethodMismatches"
import { NotesSection } from "./NotesSection"
import { OrderActions } from "./OrderActions"
import { OrderBuyerCard } from "./OrderBuyerCard"
import { OrderHistory } from "./OrderHistory"
import { HoldNotice } from "./OrderHold"
import { OrderMoreActions } from "./OrderMoreActions"
import { OrderSteps } from "./OrderSteps"
import { OrderTags } from "./OrderTags"
import { PaymentsPanel } from "./PaymentsPanel"
import { ReturnsPanel } from "./ReturnsPanel"

/** Order view with its money actions (cancel, capture), notes, documents and fulfillment. */
export function OrderDetail({ id }: { id: string }) {
  const { can } = usePermissions()
  const query = useQuery(rpc.admin.orders.get.queryOptions({ input: { id } }))
  usePageTitle(query.data ? `#${query.data.order.number}` : null)
  if (query.error) return <Alert variant="error">{toApiError(query.error).message}</Alert>
  if (!query.data) return <SkeletonCard className="h-48" />

  const { order, paymentWarnings = [] } = query.data
  const money = (minor: number) => formatMoney(minor, order.currency)
  // the first rows add up; tax and discount are already inside those amounts
  const totals: [string, number][] = [
    [m.subtotal(), order.totalGross - order.shippingTotal - order.tip],
    [m.shipping(), order.shippingTotal - order.paymentFee],
    ...(order.paymentFee ? [[m.payment_fee(), order.paymentFee] satisfies [string, number]] : []),
    ...(order.tip ? [[m.tip(), order.tip] satisfies [string, number]] : []),
    [m.total(), order.totalGross],
    ...(order.taxTotal ? [[m.includes_tax(), order.taxTotal] satisfies [string, number]] : []),
    ...(order.discountTotal
      ? [[m.discount_already_applied(), order.discountTotal] satisfies [string, number]]
      : []),
  ]

  return (
    <PageContainer>
      <Container className="flex flex-wrap items-center gap-3">
        <Heading level="h1">{m.order_2({ number: order.number })}</Heading>
        <Badge>{statusLabel(order.state)}</Badge>
        <PaymentBadge order={order} />
        <FulfillmentBadge status={order.fulfillmentStatus} />
        <Text size="small" className="text-muted-foreground">
          {formatDate(order.placedAt)}
        </Text>
        {order.company ? (
          <Text size="small" className="text-muted-foreground">
            {m.company_2()}{" "}
            <Link
              to="/companies/$companyId"
              params={{ companyId: order.company.id }}
              className="hover:underline"
            >
              {order.company.name}
            </Link>
          </Text>
        ) : null}
        {order.paymentTermsDays != null ? (
          <Text size="small" className="text-muted-foreground">
            {m.payment_terms_net_days({
              paymentTermsDays: order.paymentTermsDays,
              detail:
                order.paymentDueAt != null
                  ? m.due({ paymentDueAt: formatDate(order.paymentDueAt) })
                  : "",
            })}
          </Text>
        ) : null}
        <OrderActions order={order} />
        <OrderMoreActions order={order} />
      </Container>
      {order.hold && order.state === "placed" ? (
        <HoldNotice orderId={order.id} reason={order.hold.reason} />
      ) : null}
      {order.stockException ? (
        <Alert variant="warning">{m.stock_was_not_reserved_for_this_order_checkout()}</Alert>
      ) : null}
      <MethodMismatchAlert items={paymentWarnings} />
      <PageColumns
        main={
          <>
            <Container className="flex flex-col items-start gap-4">
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHeaderCell>{m.item()}</TableHeaderCell>
                    <TableHeaderCell>{m.sku()}</TableHeaderCell>
                    <TableHeaderCell className="text-end">{m.qty()}</TableHeaderCell>
                    <TableHeaderCell className="text-end">{m.unit_price()}</TableHeaderCell>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {order.lines.map((line) => (
                    <TableRow key={line.id}>
                      <TableCell>
                        {line.name}
                        {line.contents?.map((part) => (
                          <Text key={part.sku} size="small" className="text-muted-foreground">
                            {part.quantity * line.quantity} × {part.name} ({part.sku})
                          </Text>
                        ))}
                        {/* no single warehouse had enough, so the packer needs both places */}
                        {line.warehouses?.map((from) => (
                          <Text
                            key={`${from.name} ${from.sku}`}
                            size="small"
                            className="text-muted-foreground"
                          >
                            {m.from_3({ units: from.units, sku: from.sku, name: from.name })}
                          </Text>
                        ))}
                        {/* The seller needs these values to produce the item. */}
                        {Object.entries(line.personalization ?? {}).map(([key, value]) =>
                          line.images[key] ? (
                            <a key={key} href={line.images[key]} target="_blank" rel="noreferrer">
                              <img
                                src={line.images[key]}
                                alt={`${line.name} ${line.labels[key] ?? key}`}
                                className="mt-1 size-24 rounded-md border border-border object-cover"
                              />
                            </a>
                          ) : (
                            <Text key={key} size="small" className="text-muted-foreground">
                              {line.labels[key] ?? key}:{" "}
                              {value === true ? m.yes_2() : String(value)}
                            </Text>
                          ),
                        )}
                      </TableCell>
                      <TableCell>{line.sku ?? "-"}</TableCell>
                      <TableCell className="text-end">{line.quantity}</TableCell>
                      <TableCell className="text-end">{money(line.unitPriceGross)}</TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
              <EditItemsPanel order={order} />
            </Container>
            <Container className="flex flex-col gap-1">
              <Heading level="h3">{m.summary()}</Heading>
              <dl className="grid grid-cols-2 gap-x-6 gap-y-1">
                {totals.map(([label, amount]) => (
                  <div key={label} className="contents">
                    <dt>
                      <Text size="small">{label}</Text>
                    </dt>
                    <dd className="text-end">
                      <Text size="small" weight={label === m.total() ? "plus" : "regular"}>
                        {money(amount)}
                      </Text>
                    </dd>
                  </div>
                ))}
              </dl>
              {order.discounts?.map((discount) => (
                <Text
                  key={`${discount.name}-${discount.couponCode}`}
                  size="small"
                  className="text-muted-foreground"
                >
                  {discount.name ?? m.discount_by_hand()}
                  {discount.couponCode ? m.code_2({ couponCode: discount.couponCode }) : ""}:{" "}
                  {money(discount.amount)}
                </Text>
              ))}
            </Container>
            <PaymentsPanel order={order} />
            <DocumentsSection orderId={order.id} />
            <DownloadsSection orderId={order.id} />
            <FulfillmentPanel
              orderId={order.id}
              lines={order.lines}
              onHold={Boolean(order.hold)}
              pickup={order.pickup}
            />
            <ReturnsPanel orderId={order.id} lines={order.lines} currency={order.currency} />
            <OrderHistory
              orderId={order.id}
              currency={order.currency}
              pickup={Boolean(order.pickup)}
            />
            <OrderSteps orderId={order.id} />
          </>
        }
        aside={
          <>
            {order.buyer ? (
              <OrderBuyerCard
                orderId={order.id}
                buyer={order.buyer}
                info={order.info}
                open={
                  order.state === "placed" &&
                  ["unfulfilled", "partially_fulfilled"].includes(order.fulfillmentStatus)
                }
              />
            ) : null}
            <OrderTags id={order.id} tags={order.tags} />
            <NotesSection orderId={order.id} />
            <RecordFieldsCard entity="order" id={order.id} canWrite={can("orders:write")} />
          </>
        }
      />
    </PageContainer>
  )
}
