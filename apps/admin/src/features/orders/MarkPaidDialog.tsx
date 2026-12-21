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
import { useMutation, useQueryClient } from "@tanstack/react-query"
import { rpc } from "../../lib/api"
import { toApiError } from "../../lib/apiError"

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
      toast.success("Payment recorded")
      void queryClient.invalidateQueries({ queryKey: rpc.admin.orders.key() })
      onClose()
    },
  })
  return (
    <FocusModal open onOpenChange={(open) => (open ? undefined : onClose())}>
      <FocusModalContent>
        <FocusModalHeader>
          <FocusModalTitle>Mark as paid</FocusModalTitle>
        </FocusModalHeader>
        <FocusModalBody className="flex flex-col gap-3">
          <FocusModalDescription>
            Record that {amount} was received, for example in cash at delivery. No payment provider
            is contacted.
          </FocusModalDescription>
          {save.error ? <Alert variant="error">{toApiError(save.error).message}</Alert> : null}
        </FocusModalBody>
        <FocusModalFooter>
          <FocusModalClose asChild>
            <Button type="button" variant="secondary" disabled={save.isPending}>
              Cancel
            </Button>
          </FocusModalClose>
          <Button type="button" isLoading={save.isPending} onClick={() => save.mutate()}>
            Mark as paid
          </Button>
        </FocusModalFooter>
      </FocusModalContent>
    </FocusModal>
  )
}
