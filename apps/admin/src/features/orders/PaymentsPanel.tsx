import {
  Alert,
  Badge,
  Button,
  Container,
  Heading,
  Table,
  TableBody,
  TableCell,
  TableHeader,
  TableHeaderCell,
  TableRow,
  Text,
} from "@openmers/ui"
import { useState } from "react"
import { formatDate, formatMoney } from "../../lib/format"
import { usePermissions } from "../../lib/permissions"
import { statusLabel } from "../../lib/statusLabel"
import { MarkPaidDialog } from "./MarkPaidDialog"
import { RefundDialog, type RefundTarget } from "./RefundDialog"

type PaymentsPanelProps = {
  order: {
    id: string
    currency: string
    paymentMethod?: string | null
    payments: { id: string; amount: number; state: string; refunded: number }[]
    payableByHand: number | null
    storeCredit: { used: number; returned: number } | null
    failedRefunds: { id: string; amount: number; state: "failed" | "unknown"; createdAt: number }[]
  }
}

/** The order's payments and spent store credit, each refundable to where it came from. */
export function PaymentsPanel({ order }: PaymentsPanelProps) {
  const { can } = usePermissions()
  const canWrite = can("orders:write")
  const [refund, setRefund] = useState<RefundTarget | null>(null)
  const [marking, setMarking] = useState(false)
  const money = (minor: number) => formatMoney(minor, order.currency)
  const credit = order.storeCredit
  const rows: { target: RefundTarget; label: string; state: string; returned: number }[] = [
    ...order.payments.map((payment) => ({
      target: {
        kind: "payment" as const,
        id: payment.id,
        remaining: payment.state === "settled" ? payment.amount - payment.refunded : 0,
      },
      label: money(payment.amount),
      state: statusLabel(payment.state),
      returned: payment.refunded,
    })),
    ...(credit
      ? [
          {
            target: {
              kind: "credit" as const,
              id: order.id,
              remaining: credit.used - credit.returned,
            },
            label: `${money(credit.used)} store credit`,
            state: "Used",
            returned: credit.returned,
          },
        ]
      : []),
  ]
  if (rows.length === 0 && order.payableByHand == null) return null

  return (
    <Container className="flex flex-col gap-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <Heading level="h3">Payments</Heading>
        {canWrite && order.payableByHand != null ? (
          <Button type="button" size="small" onClick={() => setMarking(true)}>
            Mark {money(order.payableByHand)} as paid
          </Button>
        ) : null}
      </div>
      {order.paymentMethod ? <Text size="small">Payment method: {order.paymentMethod}</Text> : null}
      {rows.length === 0 ? (
        <Text size="small" className="text-muted-foreground">
          No payment recorded yet.
        </Text>
      ) : (
        <Table>
          <TableHeader>
            <TableRow>
              <TableHeaderCell>Amount</TableHeaderCell>
              <TableHeaderCell>Status</TableHeaderCell>
              <TableHeaderCell className="text-right">Refunded</TableHeaderCell>
              <TableHeaderCell />
            </TableRow>
          </TableHeader>
          <TableBody>
            {rows.map((row) => (
              <TableRow key={row.target.id}>
                <TableCell>{row.label}</TableCell>
                <TableCell>
                  <Badge size="2xsmall">{row.state}</Badge>
                </TableCell>
                <TableCell className="text-right">{money(row.returned)}</TableCell>
                <TableCell className="text-right">
                  {canWrite && row.target.remaining > 0 ? (
                    <Button
                      type="button"
                      size="small"
                      variant="secondary"
                      aria-label={
                        row.returned > 0
                          ? `Refund the remaining ${money(row.target.remaining)} of ${row.label}`
                          : `Refund ${row.label}`
                      }
                      onClick={() => setRefund(row.target)}
                    >
                      Refund
                    </Button>
                  ) : null}
                </TableCell>
              </TableRow>
            ))}
          </TableBody>
        </Table>
      )}
      {order.failedRefunds.map((failed) => (
        <Alert key={failed.id} variant={failed.state === "failed" ? "error" : "warning"}>
          Refund of {money(failed.amount)} on {formatDate(failed.createdAt)}:{" "}
          {failed.state === "failed"
            ? "the payment provider refused it and the customer did not get this money."
            : "the payment provider did not answer. It is checked again automatically."}
        </Alert>
      ))}
      {refund ? (
        <RefundDialog target={refund} currency={order.currency} onClose={() => setRefund(null)} />
      ) : null}
      {marking && order.payableByHand != null ? (
        <MarkPaidDialog
          orderId={order.id}
          amount={money(order.payableByHand)}
          onClose={() => setMarking(false)}
        />
      ) : null}
    </Container>
  )
}
