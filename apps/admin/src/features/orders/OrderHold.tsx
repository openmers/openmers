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
import { Clock } from "@openmers/ui/icons"
import { useMutation, useQueryClient } from "@tanstack/react-query"
import { useState } from "react"
import { rpc } from "../../lib/api"
import { toApiError } from "../../lib/apiError"
import { usePermissions } from "../../lib/permissions"
import { m } from "../../paraglide/messages.js"

export function HoldDialog({ orderId, onClose }: { orderId: string; onClose: () => void }) {
  const queryClient = useQueryClient()
  const [reason, setReason] = useState("")
  const hold = useMutation({
    mutationFn: () => rpc.admin.orders.hold({ id: orderId, reason: reason.trim() }),
    onSuccess: () => {
      toast.success(m.shipping_is_on_hold())
      void queryClient.invalidateQueries({ queryKey: rpc.admin.orders.key() })
      onClose()
    },
  })
  return (
    <FocusModal open onOpenChange={(next) => (next ? undefined : onClose())}>
      <FocusModalContent>
        <FocusModalHeader>
          <FocusModalTitle>{m.put_shipping_on_hold()}</FocusModalTitle>
        </FocusModalHeader>
        <FocusModalBody className="flex flex-col gap-3">
          <FocusModalDescription>
            {m.no_shipment_can_be_made_until_you_release()}
          </FocusModalDescription>
          <Textarea
            aria-label={m.reason_for_the_hold()}
            placeholder={m.for_example_waiting_for_the_customer_to_confirm()}
            rows={3}
            maxLength={500}
            value={reason}
            onChange={(event) => setReason(event.target.value)}
          />
          {hold.error ? <Alert variant="error">{toApiError(hold.error).message}</Alert> : null}
        </FocusModalBody>
        <FocusModalFooter>
          <Button type="button" variant="secondary" onClick={onClose}>
            {m.cancel()}
          </Button>
          <Button
            type="button"
            disabled={reason.trim() === ""}
            isLoading={hold.isPending}
            onClick={() => hold.mutate()}
          >
            <Clock aria-hidden />
            {m.put_on_hold()}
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
      toast.success(m.the_order_can_be_shipped_again())
      void queryClient.invalidateQueries({ queryKey: rpc.admin.orders.key() })
    },
    onError: (error) => toast.error(toApiError(error).message),
  })
  return (
    <Alert variant="warning">
      <span className="flex flex-wrap items-center gap-3">
        <span className="break-words">{m.shipping_is_on_hold_2({ reason })}</span>
        {can("orders:write") ? (
          <Button
            type="button"
            size="small"
            variant="secondary"
            isLoading={release.isPending}
            onClick={() => release.mutate()}
          >
            {m.release()}
          </Button>
        ) : null}
      </span>
    </Alert>
  )
}
