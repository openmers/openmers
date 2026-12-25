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
import { type ComponentProps, useState } from "react"
import { rpc } from "../../lib/api"
import { toApiError } from "../../lib/apiError"
import { m } from "../../paraglide/messages.js"
import { CarrierNames } from "./CarrierNames"

/** `quantity`: what is still to be shipped. */
type Line = { id: string; name: string; quantity: number }

/** Create-shipment form: pick lines and quantities, optional carrier and tracking number. */
export function CreateShipmentDialog({
  open,
  onOpenChange,
  ...form
}: {
  open: boolean
  onOpenChange: (open: boolean) => void
} & Omit<ComponentProps<typeof ShipmentForm>, "onClose">) {
  return (
    <FocusModal open={open} onOpenChange={onOpenChange}>
      <FocusModalContent>
        <ShipmentForm onClose={() => onOpenChange(false)} {...form} />
      </FocusModalContent>
    </FocusModal>
  )
}

/** Mounted with the open dialog, so every opening starts fresh and a refetched order keeps what was typed. */
function ShipmentForm({
  onClose,
  orderId,
  lines,
  onCreated,
  pickup = false,
}: {
  onClose: () => void
  orderId: string
  lines: Line[]
  onCreated: () => void
  /** The customer collects it, so there is no carrier. */
  pickup?: boolean
}) {
  const [qty, setQty] = useState<Record<string, number>>(() =>
    Object.fromEntries(lines.map((line) => [line.id, line.quantity])),
  )
  const [carrier, setCarrier] = useState("")
  const [tracking, setTracking] = useState("")
  const [page, setPage] = useState("")
  const [touched, setTouched] = useState(false)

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
      toast.success(pickup ? m.packed_mark_it_ready_to_tell_the_customer() : m.shipment_created())
      onClose()
      onCreated()
    },
    onError: (error) => toast.error(toApiError(error).message),
  })
  const selectedUnits = Object.values(qty).reduce((sum, n) => sum + (n || 0), 0)

  return (
    <>
      <FocusModalHeader>
        <FocusModalTitle>{pickup ? m.prepare_for_pickup() : m.create_shipment()}</FocusModalTitle>
      </FocusModalHeader>
      <FocusModalBody>
        <div className="flex flex-col gap-3">
          {lines.map((line) => (
            <div key={line.id} className="flex items-end gap-2">
              <div className="flex-1">
                <Text size="small">{line.name}</Text>
                <Text size="small" className="text-muted-foreground">
                  {line.quantity} {pickup ? m.to_prepare() : m.to_ship()}
                </Text>
              </div>
              <div className="flex w-28 flex-col gap-1">
                <Label htmlFor={`qty-${line.id}`}>{m.qty()}</Label>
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
                <Label htmlFor="carrier">{m.carrier()}</Label>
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
                <Label htmlFor="tracking">{m.tracking_number()}</Label>
                <Input
                  id="tracking"
                  maxLength={120}
                  value={tracking}
                  onChange={(e) => setTracking(e.target.value)}
                />
              </div>
              <div className="flex flex-col gap-1">
                <Label htmlFor="tracking-url">{m.tracking_link()}</Label>
                <Input
                  id="tracking-url"
                  type="url"
                  maxLength={500}
                  aria-describedby="tracking-url-hint"
                  value={page}
                  onChange={(e) => setPage(e.target.value)}
                />
                <Hint id="tracking-url-hint">
                  {m.optional_the_carriers_in_the_list_have_their()}
                </Hint>
              </div>
            </>
          )}
          {touched && selectedUnits === 0 ? (
            <Hint variant="error" role="alert">
              {m.select_at_least_one_line()}
            </Hint>
          ) : null}
        </div>
      </FocusModalBody>
      <FocusModalFooter>
        <FocusModalClose asChild>
          <Button type="button" variant="secondary" disabled={create.isPending}>
            {m.cancel()}
          </Button>
        </FocusModalClose>
        <Button
          type="button"
          isLoading={create.isPending}
          disabled={selectedUnits === 0}
          onClick={() => create.mutate()}
        >
          {m.create()}
        </Button>
      </FocusModalFooter>
    </>
  )
}
