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
  toast,
} from "@openmers/ui"
import { Undo2 } from "@openmers/ui/icons"
import { useMutation, useQueryClient } from "@tanstack/react-query"
import { useState } from "react"
import { rpc } from "../../lib/api"
import { toApiError } from "../../lib/apiError"
import { formatMoney } from "../../lib/format"
import { m } from "../../paraglide/messages.js"

/**
 * A received return whose payment method cannot refund through the provider: remind the admin to
 * pay it back and record it. The key is the one the refund job uses, so it is counted once.
 */
export function ManualRefundNotice({
  orderId,
  returnId,
  due,
  currency,
  canWrite,
  onRecorded,
}: {
  orderId: string
  returnId: string
  due: { paymentId: string; amount: number }
  currency: string
  canWrite: boolean
  onRecorded: () => void
}) {
  const queryClient = useQueryClient()
  const [open, setOpen] = useState(false)
  const amount = formatMoney(due.amount, currency)

  const record = useMutation({
    mutationFn: () =>
      rpc.admin.payments.refund({
        id: due.paymentId,
        amount: due.amount,
        idempotencyKey: `return:${returnId}:${due.paymentId}`,
        reason: m.return_received(),
      }),
    onSuccess: () => {
      toast.success(m.refund_recorded())
      setOpen(false)
      onRecorded()
      void queryClient.invalidateQueries({
        queryKey: rpc.admin.orders.get.key({ input: { id: orderId } }),
      })
    },
    onError: (error) => toast.error(toApiError(error).message),
  })

  return (
    <div className="flex flex-col gap-2">
      <Alert variant="warning">
        {m.this_payment_method_cannot_refund_automatically_pay_back({ amount })}
      </Alert>
      {canWrite ? (
        <div>
          <Button type="button" size="small" onClick={() => setOpen(true)}>
            <Undo2 aria-hidden />
            {m.record_refund()}
          </Button>
        </div>
      ) : null}
      <FocusModal open={open} onOpenChange={setOpen}>
        <FocusModalContent>
          <FocusModalHeader>
            <FocusModalTitle>{m.record_refund()}</FocusModalTitle>
          </FocusModalHeader>
          <FocusModalBody className="p-6">
            <FocusModalDescription>
              {m.record_the_paid_back_outside_the_system_this({ amount })}
            </FocusModalDescription>
          </FocusModalBody>
          <FocusModalFooter>
            <FocusModalClose asChild>
              <Button type="button" variant="secondary" disabled={record.isPending}>
                {m.cancel()}
              </Button>
            </FocusModalClose>
            <Button type="button" isLoading={record.isPending} onClick={() => record.mutate()}>
              <Undo2 aria-hidden />
              {m.record_refund()}
            </Button>
          </FocusModalFooter>
        </FocusModalContent>
      </FocusModal>
    </div>
  )
}
