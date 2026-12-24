import {
  Alert,
  Button,
  FocusModal,
  FocusModalBody,
  FocusModalContent,
  FocusModalDescription,
  FocusModalFooter,
  FocusModalHeader,
  FocusModalTitle,
  Textarea,
  toast,
} from "@openmers/ui"
import { useMutation, useQueryClient } from "@tanstack/react-query"
import { useState } from "react"
import { rpc } from "../../lib/api"
import { toApiError } from "../../lib/apiError"
import { usePermissions } from "../../lib/permissions"

export function HoldDialog({ orderId, onClose }: { orderId: string; onClose: () => void }) {
  const queryClient = useQueryClient()
  const [reason, setReason] = useState("")
  const hold = useMutation({
    mutationFn: () => rpc.admin.orders.hold({ id: orderId, reason: reason.trim() }),
    onSuccess: () => {
      toast.success("Shipping is on hold")
      void queryClient.invalidateQueries({ queryKey: rpc.admin.orders.key() })
      onClose()
    },
  })
  return (
    <FocusModal open onOpenChange={(next) => (next ? undefined : onClose())}>
      <FocusModalContent>
        <FocusModalHeader>
          <FocusModalTitle>Put shipping on hold</FocusModalTitle>
        </FocusModalHeader>
        <FocusModalBody className="flex flex-col gap-3">
          <FocusModalDescription>
            No shipment can be made until you release the order. The customer is not told.
          </FocusModalDescription>
          <Textarea
            aria-label="Reason for the hold"
            placeholder="For example: waiting for the customer to confirm the address"
            rows={3}
            maxLength={500}
            value={reason}
            onChange={(event) => setReason(event.target.value)}
          />
          {hold.error ? <Alert variant="error">{toApiError(hold.error).message}</Alert> : null}
        </FocusModalBody>
        <FocusModalFooter>
          <Button type="button" variant="secondary" onClick={onClose}>
            Cancel
          </Button>
          <Button
            type="button"
            disabled={reason.trim() === ""}
            isLoading={hold.isPending}
            onClick={() => hold.mutate()}
          >
            Put on hold
          </Button>
        </FocusModalFooter>
      </FocusModalContent>
    </FocusModal>
  )
}

/** Tells why nothing is shipped, with the way out. */
export function HoldNotice({ orderId, reason }: { orderId: string; reason: string }) {
  const { can } = usePermissions()
  const queryClient = useQueryClient()
  const release = useMutation({
    mutationFn: () => rpc.admin.orders.release({ id: orderId }),
    onSuccess: () => {
      toast.success("The order can be shipped again")
      void queryClient.invalidateQueries({ queryKey: rpc.admin.orders.key() })
    },
    onError: (error) => toast.error(toApiError(error).message),
  })
  return (
    <Alert variant="warning">
      <span className="flex flex-wrap items-center gap-3">
        <span className="break-words">Shipping is on hold: {reason}</span>
        {can("orders:write") ? (
          <Button
            type="button"
            size="small"
            variant="secondary"
            isLoading={release.isPending}
            onClick={() => release.mutate()}
          >
            Release
          </Button>
        ) : null}
      </span>
    </Alert>
  )
}
