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
import { Undo2 } from "@openmers/ui/icons"
import { useState } from "react"
import { formatDate, formatMoney } from "../../lib/format"
import { usePermissions } from "../../lib/permissions"
import { statusLabel } from "../../lib/statusLabel"
import { m } from "../../paraglide/messages.js"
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
            label: m.store_credit_2({ used: money(credit.used) }),
            state: m.used(),
            returned: credit.returned,
          },
        ]
      : []),
  ]
  if (rows.length === 0 && order.payableByHand == null) return null

  return (
    <Container className="flex flex-col gap-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <Heading level="h3">{m.payments()}</Heading>
        {canWrite && order.payableByHand != null ? (
          <Button type="button" size="small" onClick={() => setMarking(true)}>
            {m.mark_as_paid_2({ payableByHand: money(order.payableByHand) })}
          </Button>
        ) : null}
      </div>
      {order.paymentMethod ? (
        <Text size="small">{m.payment_method_2({ paymentMethod: order.paymentMethod })}</Text>
      ) : null}
      {rows.length === 0 ? (
        <Text size="small" className="text-muted-foreground">
          {m.no_payment_recorded_yet()}
        </Text>
      ) : (
        <Table>
          <TableHeader>
            <TableRow>
              <TableHeaderCell>{m.amount()}</TableHeaderCell>
              <TableHeaderCell>{m.status()}</TableHeaderCell>
              <TableHeaderCell className="text-end">{m.refunded()}</TableHeaderCell>
              <TableHeaderCell />
            </TableRow>
          </TableHeader>
          <TableBody>
            {rows.map((row) => (
              <TableRow key={row.target.id}>
                <TableCell>{row.label}</TableCell>
                <TableCell>
                  <Badge>{statusLabel(row.state)}</Badge>
                </TableCell>
                <TableCell className="text-end">{money(row.returned)}</TableCell>
                <TableCell className="text-end">
                  {canWrite && row.target.remaining > 0 ? (
                    <Button
                      type="button"
                      size="small"
                      variant="secondary"
                      aria-label={
                        row.returned > 0
                          ? m.refund_the_remaining_of({
                              remaining: money(row.target.remaining),
                              label: row.label,
                            })
                          : m.refund({ label: row.label })
                      }
                      onClick={() => setRefund(row.target)}
                    >
                      <Undo2 aria-hidden />
                      {m.refund_2()}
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
          {m.refund_of_on({
            amount: money(failed.amount),
            createdAt: formatDate(failed.createdAt),
            detail:
              failed.state === "failed"
                ? m.the_payment_provider_refused_it_and_the_customer()
                : m.the_payment_provider_did_not_answer_it_is(),
          })}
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
