import {
  Alert,
  Button,
  FocusModal,
  FocusModalBody,
  FocusModalClose,
  FocusModalContent,
  FocusModalDescription,
  FocusModalFooter,
  FocusModalHeader,
  FocusModalTitle,
  Text,
  Textarea,
  toast,
} from "@openmers/ui"
import { X } from "@openmers/ui/icons"
import { useMutation, useQueryClient } from "@tanstack/react-query"
import { useState } from "react"
import { RpcError, rpc } from "../../lib/api"
import { toApiError } from "../../lib/apiError"
import { formatMoney } from "../../lib/format"
import { usePermissions } from "../../lib/permissions"
import { serverLabel, serverText } from "../../lib/serverText"
import { m } from "../../paraglide/messages.js"

type Payment = { id: string; amount: number; state: string }
type OrderActionsProps = {
  order: {
    id: string
    number: string
    state: string
    fulfillmentStatus: string
    currency: string
    payments: Payment[]
    canComplete: boolean
    completeBlockedReason: string | null
  }
}

type Dialog = { kind: "cancel" } | { kind: "capture"; payment: Payment } | { kind: "complete" }

const TITLES = {
  cancel: m.cancel_order(),
  capture: m.capture_payment(),
  complete: m.complete_order(),
}

/**
 * Money actions of one order: cancel (only while open) and capture of each `authorized` payment.
 * Both need `orders:write`; the API enforces it, the permission check only hides the actions.
 */
export function OrderActions({ order }: OrderActionsProps) {
  const { can } = usePermissions()
  const queryClient = useQueryClient()
  const [dialog, setDialog] = useState<Dialog | null>(null)
  const [reason, setReason] = useState("")
  const [error, setError] = useState<string | null>(null)
  const [failedRefunds, setFailedRefunds] = useState(0)
  const [failedReleases, setFailedReleases] = useState(0)

  const invalidate = () => {
    void queryClient.invalidateQueries({ queryKey: rpc.admin.orders.key() })
  }
  const close = () => {
    setDialog(null)
    setReason("")
    setError(null)
  }
  const open = (next: Dialog) => {
    setError(null)
    setReason("")
    setDialog(next)
  }

  const blocked = order.completeBlockedReason ? serverLabel(order.completeBlockedReason) : undefined
  const isOpen = order.state === "placed"
  const cancel = useMutation({
    mutationFn: () => rpc.admin.orders.cancel({ id: order.id, reason: reason.trim() || undefined }),
    onSuccess: (result) => {
      toast.success(isOpen ? m.order_cancelled() : m.card_hold_checked())
      setFailedRefunds(result.failedRefunds.length)
      setFailedReleases(result.failedReleases.length)
      close()
      invalidate()
    },
    onError: (failure) => setError(toApiError(failure).message),
  })
  const capture = useMutation({
    mutationFn: (payment: Payment) => rpc.admin.payments.capture({ id: payment.id }),
    onSuccess: () => {
      toast.success(m.payment_captured())
      close()
      invalidate()
    },
    onError: (failure) => setError(toApiError(failure).message),
  })
  const complete = useMutation({
    mutationFn: () => rpc.admin.orders.transition({ id: order.id, to: "completed" }),
    onSuccess: () => {
      toast.success(m.order_completed())
      close()
      invalidate()
    },
    // The server's own reason first; else the text of its code.
    onError: (failure) =>
      setError(
        (failure instanceof RpcError && serverText(failure.message)) || toApiError(failure).message,
      ),
  })

  const actions = { cancel, capture, complete }
  function confirm() {
    if (dialog?.kind === "cancel") cancel.mutate()
    if (dialog?.kind === "complete") complete.mutate()
    if (dialog?.kind === "capture") capture.mutate(dialog.payment)
  }

  if (!can("orders:write")) return null
  // The API refuses once a shipment exists; that shipment is cancelled first.
  const canCancel = isOpen && order.fulfillmentStatus === "unfulfilled"
  const authorized = order.payments.filter((payment) => payment.state === "authorized")
  // Stays visible after the refetch hides the actions of the now cancelled order.
  const warning =
    failedRefunds > 0 ? (
      <Alert variant="warning" dismissible className="w-full">
        {m.order_cancelled_but_refunds_failed_refund_manually({ count: failedRefunds })}
      </Alert>
    ) : null
  if (!isOpen && authorized.length === 0) return warning

  return (
    <div className="flex flex-wrap items-center gap-2">
      {warning}
      {failedReleases > 0 ? (
        <Alert variant="warning" dismissible className="w-full">
          {m.the_amount_held_on_the_card_could_not()}
        </Alert>
      ) : null}
      {isOpen ? (
        <div className="flex flex-col items-start gap-1">
          <Button
            type="button"
            size="small"
            disabled={!order.canComplete}
            title={blocked}
            onClick={() => open({ kind: "complete" })}
          >
            {m.complete_order()}
          </Button>
          {!order.canComplete && blocked ? (
            <Text size="small" className="text-muted-foreground">
              {blocked}
            </Text>
          ) : null}
        </div>
      ) : null}
      {canCancel ? (
        <Button
          type="button"
          size="small"
          variant="secondary"
          onClick={() => open({ kind: "cancel" })}
        >
          <X aria-hidden />
          {m.cancel_order()}
        </Button>
      ) : null}
      {order.state === "cancelled" ? (
        // cancelling again resumes what is left: here the uncaptured amount still held on the card
        <Button
          type="button"
          size="small"
          isLoading={cancel.isPending}
          onClick={() => cancel.mutate()}
        >
          {m.release_card_hold()}
        </Button>
      ) : (
        authorized.map((payment) => (
          <Button
            key={payment.id}
            type="button"
            size="small"
            onClick={() => open({ kind: "capture", payment })}
          >
            {m.capture({ amount: formatMoney(payment.amount, order.currency) })}
          </Button>
        ))
      )}
      {dialog ? (
        <FocusModal open onOpenChange={(next) => (next ? undefined : close())}>
          <FocusModalContent>
            <FocusModalHeader>
              <FocusModalTitle>{TITLES[dialog.kind]}</FocusModalTitle>
            </FocusModalHeader>
            <FocusModalBody className="flex flex-col gap-3">
              <FocusModalDescription>
                {dialog.kind === "cancel"
                  ? m.cancelling_releases_the_reserved_stock_and_refunds_any()
                  : dialog.kind === "complete"
                    ? m.mark_order_as_completed_this_closes_the_open({ number: order.number })
                    : m.capture_from_this_authorized_payment({
                        amount: formatMoney(dialog.payment.amount, order.currency),
                      })}
              </FocusModalDescription>
              {dialog.kind === "cancel" ? (
                <Textarea
                  aria-label={m.cancellation_reason()}
                  placeholder={m.reason_optional()}
                  rows={3}
                  maxLength={500}
                  value={reason}
                  onChange={(event) => setReason(event.target.value)}
                />
              ) : null}
              {error ? <Alert variant="error">{error}</Alert> : null}
              <Text size="small" className="text-muted-foreground">
                {dialog.kind === "capture"
                  ? m.payment({ id: dialog.payment.id })
                  : m.order_2({ number: order.number })}
              </Text>
            </FocusModalBody>
            <FocusModalFooter>
              <FocusModalClose asChild>
                <Button
                  type="button"
                  variant="secondary"
                  disabled={cancel.isPending || capture.isPending || complete.isPending}
                >
                  {m.keep_2()}
                </Button>
              </FocusModalClose>
              <Button type="button" isLoading={actions[dialog.kind].isPending} onClick={confirm}>
                {TITLES[dialog.kind]}
              </Button>
            </FocusModalFooter>
          </FocusModalContent>
        </FocusModal>
      ) : null}
    </div>
  )
}
