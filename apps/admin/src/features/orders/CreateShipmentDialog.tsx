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
  Text,
  toast,
} from "@openmers/ui"
import { useMutation } from "@tanstack/react-query"
import { useEffect, useState } from "react"
import { rpc } from "../../lib/api"
import { toApiError } from "../../lib/apiError"
import { CarrierNames } from "./CarrierNames"

/** `quantity`: what is still to be shipped. */
type Line = { id: string; name: string; quantity: number }

/** Create-shipment form: pick lines and quantities, optional carrier and tracking number. */
export function CreateShipmentDialog({
  open,
  onOpenChange,
  orderId,
  lines,
  onCreated,
  pickup = false,
}: {
  open: boolean
  onOpenChange: (open: boolean) => void
  orderId: string
  lines: Line[]
  onCreated: () => void
  /** The customer collects it, so there is no carrier. */
  pickup?: boolean
}) {
  const [qty, setQty] = useState<Record<string, number>>({})
  const [carrier, setCarrier] = useState("")
  const [tracking, setTracking] = useState("")
  const [page, setPage] = useState("")
  const [touched, setTouched] = useState(false)

  useEffect(() => {
    if (!open) return
    setQty(Object.fromEntries(lines.map((line) => [line.id, line.quantity])))
    setCarrier("")
    setTracking("")
    setPage("")
    setTouched(false)
  }, [open, lines])

  const create = useMutation({
    mutationFn: () => {
      const selected = lines
        .filter((line) => (qty[line.id] ?? 0) > 0)
        .map((line) => ({ orderLineId: line.id, quantity: qty[line.id] ?? 0 }))
      return rpc.admin.fulfillments.create({
        orderId,
        lines: selected,
        carrier: carrier.trim() || undefined,
        trackingNumber: tracking.trim() || undefined,
        trackingUrl: page.trim() || undefined,
      })
    },
    onSuccess: () => {
      toast.success(pickup ? "Packed. Mark it ready to tell the customer." : "Shipment created")
      onOpenChange(false)
      onCreated()
    },
    onError: (error) => toast.error(toApiError(error).message),
  })
  const selectedUnits = Object.values(qty).reduce((sum, n) => sum + (n || 0), 0)

  return (
    <FocusModal open={open} onOpenChange={onOpenChange}>
      <FocusModalContent>
        <FocusModalHeader>
          <FocusModalTitle>{pickup ? "Prepare for pickup" : "Create shipment"}</FocusModalTitle>
        </FocusModalHeader>
        <FocusModalBody>
          <div className="flex flex-col gap-3">
            {lines.map((line) => (
              <div key={line.id} className="flex items-end gap-2">
                <div className="flex-1">
                  <Text size="small">{line.name}</Text>
                  <Text size="small" className="text-muted-foreground">
                    {line.quantity} {pickup ? "to prepare" : "to ship"}
                  </Text>
                </div>
                <div className="flex w-24 flex-col gap-1">
                  <Label htmlFor={`qty-${line.id}`}>Qty</Label>
                  <Input
                    id={`qty-${line.id}`}
                    type="number"
                    min={0}
                    max={line.quantity}
                    value={qty[line.id] ?? 0}
                    onChange={(event) => {
                      setQty({ ...qty, [line.id]: Number(event.target.value) })
                      setTouched(true)
                    }}
                  />
                </div>
              </div>
            ))}
            {pickup ? null : (
              <>
                <div className="flex flex-col gap-1">
                  <Label htmlFor="carrier">Carrier</Label>
                  <Input
                    id="carrier"
                    maxLength={120}
                    list="carrier-names"
                    value={carrier}
                    onChange={(e) => setCarrier(e.target.value)}
                  />
                  <CarrierNames id="carrier-names" />
                </div>
                <div className="flex flex-col gap-1">
                  <Label htmlFor="tracking">Tracking number</Label>
                  <Input
                    id="tracking"
                    maxLength={120}
                    value={tracking}
                    onChange={(e) => setTracking(e.target.value)}
                  />
                </div>
                <div className="flex flex-col gap-1">
                  <Label htmlFor="tracking-url">Tracking link</Label>
                  <Input
                    id="tracking-url"
                    type="url"
                    maxLength={500}
                    aria-describedby="tracking-url-hint"
                    value={page}
                    onChange={(e) => setPage(e.target.value)}
                  />
                  <Hint id="tracking-url-hint">
                    Optional. The carriers in the list have their link ready. For any other, paste
                    the page of this parcel once; its later parcels get their own link.
                  </Hint>
                </div>
              </>
            )}
            {touched && selectedUnits === 0 ? (
              <Hint variant="error" role="alert">
                Select at least one line.
              </Hint>
            ) : null}
          </div>
        </FocusModalBody>
        <FocusModalFooter>
          <FocusModalClose asChild>
            <Button type="button" variant="secondary" disabled={create.isPending}>
              Cancel
            </Button>
          </FocusModalClose>
          <Button
            type="button"
            isLoading={create.isPending}
            disabled={selectedUnits === 0}
            onClick={() => create.mutate()}
          >
            Create
          </Button>
        </FocusModalFooter>
      </FocusModalContent>
    </FocusModal>
  )
}
