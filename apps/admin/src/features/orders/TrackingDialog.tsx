import {
  Button,
  FocusModal,
  FocusModalBody,
  FocusModalClose,
  FocusModalContent,
  FocusModalFooter,
  FocusModalHeader,
  FocusModalTitle,
  Hint,
  Input,
  Label,
  toast,
} from "@openmers/ui"
import { useMutation } from "@tanstack/react-query"
import { useState } from "react"
import { rpc } from "../../lib/api"
import { toApiError } from "../../lib/apiError"
import { CarrierNames } from "./CarrierNames"

export type Parcel = { id: string; carrier: string | null; trackingNumber: string | null }

/** Corrects the carrier and number of a shipment that is on its way. */
export function TrackingDialog({
  parcel,
  onClose,
  onSaved,
}: {
  parcel: Parcel
  onClose: () => void
  onSaved: () => void
}) {
  const [carrier, setCarrier] = useState(parcel.carrier ?? "")
  const [trackingNumber, setNumber] = useState(parcel.trackingNumber ?? "")
  const [trackingUrl, setPage] = useState("")
  const save = useMutation({
    mutationFn: () =>
      rpc.admin.fulfillments.updateTracking({
        id: parcel.id,
        carrier,
        trackingNumber,
        trackingUrl: trackingUrl.trim() || undefined,
      }),
    onSuccess: () => {
      toast.success("Tracking saved")
      onSaved()
    },
    onError: (error) => toast.error(toApiError(error).message),
  })

  return (
    <FocusModal open onOpenChange={(open) => (open ? undefined : onClose())}>
      <FocusModalContent>
        <FocusModalHeader>
          <FocusModalTitle>Edit tracking</FocusModalTitle>
        </FocusModalHeader>
        <FocusModalBody>
          <div className="flex flex-col gap-3">
            <div className="flex flex-col gap-1">
              <Label htmlFor="edit-carrier">Carrier</Label>
              <Input
                id="edit-carrier"
                maxLength={120}
                list="edit-carrier-names"
                value={carrier}
                onChange={(event) => setCarrier(event.target.value)}
              />
              <CarrierNames id="edit-carrier-names" />
            </div>
            <div className="flex flex-col gap-1">
              <Label htmlFor="edit-tracking">Tracking number</Label>
              <Input
                id="edit-tracking"
                maxLength={120}
                value={trackingNumber}
                onChange={(event) => setNumber(event.target.value)}
              />
            </div>
            <div className="flex flex-col gap-1">
              <Label htmlFor="edit-tracking-url">Tracking link</Label>
              <Input
                id="edit-tracking-url"
                type="url"
                maxLength={500}
                aria-describedby="edit-tracking-hint"
                value={trackingUrl}
                onChange={(event) => setPage(event.target.value)}
              />
              <Hint id="edit-tracking-hint">
                Only for a carrier that is not in the list. The customer's order page changes at
                once; to tell them, send the shipping e-mail again from the order's history.
              </Hint>
            </div>
          </div>
        </FocusModalBody>
        <FocusModalFooter>
          <FocusModalClose asChild>
            <Button type="button" variant="secondary" disabled={save.isPending}>
              Cancel
            </Button>
          </FocusModalClose>
          <Button type="button" isLoading={save.isPending} onClick={() => save.mutate()}>
            Save
          </Button>
        </FocusModalFooter>
      </FocusModalContent>
    </FocusModal>
  )
}
