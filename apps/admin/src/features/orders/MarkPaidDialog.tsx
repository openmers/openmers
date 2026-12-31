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
import { Check } from "@openmers/ui/icons"
import { useMutation, useQueryClient } from "@tanstack/react-query"
import { rpc } from "../../lib/api"
import { toApiError } from "../../lib/apiError"
import { m } from "../../paraglide/messages.js"

/** Records the unpaid rest of an order as received outside the system (cash at delivery). */
export function MarkPaidDialog({
  orderId,
  amount,
  onClose,
}: {
  orderId: string
  amount: string
  onClose: () => void
}) {
  const queryClient = useQueryClient()
  const save = useMutation({
    mutationFn: () => rpc.admin.payments.markPaid({ order: orderId }),
    onSuccess: () => {
      toast.success(m.payment_recorded())
      void queryClient.invalidateQueries({ queryKey: rpc.admin.orders.key() })
      onClose()
    },
  })
  return (
    <FocusModal open onOpenChange={(open) => (open ? undefined : onClose())}>
      <FocusModalContent>
        <FocusModalHeader>
          <FocusModalTitle>{m.mark_as_paid()}</FocusModalTitle>
        </FocusModalHeader>
        <FocusModalBody className="flex flex-col gap-3">
          <FocusModalDescription>
            {m.record_that_was_received_for_example_in_cash({ amount })}
          </FocusModalDescription>
          {save.error ? <Alert variant="error">{toApiError(save.error).message}</Alert> : null}
        </FocusModalBody>
        <FocusModalFooter>
          <FocusModalClose asChild>
            <Button type="button" variant="secondary" disabled={save.isPending}>
              {m.cancel()}
            </Button>
          </FocusModalClose>
          <Button type="button" isLoading={save.isPending} onClick={() => save.mutate()}>
            <Check aria-hidden />
            {m.mark_as_paid()}
          </Button>
        </FocusModalFooter>
      </FocusModalContent>
    </FocusModal>
  )
}
