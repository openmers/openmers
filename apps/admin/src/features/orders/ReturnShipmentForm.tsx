import {
  Button,
  Input,
  Label,
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
  toast,
} from "@openmers/ui"
import { useMutation } from "@tanstack/react-query"
import { type FormEvent, useState } from "react"
import { rpc } from "../../lib/api"
import { toApiError } from "../../lib/apiError"
import { m } from "../../paraglide/messages.js"
import { CarrierNames } from "./CarrierNames"

type Status = "awaiting" | "shipped" | "delivered"

type Shipment = {
  id: string
  returnCode: string | null
  shipmentStatus: Status | null
  shipmentCarrier: string | null
  trackingNumber: string | null
}

/** Seller-paid return shipment, recorded by hand: code, carrier, tracking number and status. */
export function ReturnShipmentForm({ data, onSaved }: { data: Shipment; onSaved: () => void }) {
  const [returnCode, setReturnCode] = useState(data.returnCode ?? "")
  const [carrier, setCarrier] = useState(data.shipmentCarrier ?? "")
  const [tracking, setTracking] = useState(data.trackingNumber ?? "")
  const [status, setStatus] = useState<Status>(data.shipmentStatus ?? "awaiting")
  const field = (name: string) => `return-${name}-${data.id}`

  const save = useMutation({
    mutationFn: () =>
      rpc.admin.returns.setShipment({
        id: data.id,
        returnCode: returnCode.trim() || undefined,
        carrier: carrier.trim() || undefined,
        trackingNumber: tracking.trim() || undefined,
        status,
      }),
    onSuccess: () => {
      toast.success(m.return_shipment_saved())
      onSaved()
    },
    onError: (error) => toast.error(toApiError(error).message),
  })

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    save.mutate()
  }

  return (
    <form className="flex flex-col gap-3" onSubmit={submit}>
      <div className="grid grid-cols-2 gap-3">
        <div className="flex flex-col gap-1">
          <Label htmlFor={field("code")}>{m.return_code()}</Label>
          <Input
            id={field("code")}
            value={returnCode}
            onChange={(event) => setReturnCode(event.target.value)}
          />
        </div>
        <div className="flex flex-col gap-1">
          <Label htmlFor={field("status-label")}>{m.status()}</Label>
          <Select value={status} onValueChange={(value) => setStatus(value as Status)}>
            <SelectTrigger aria-labelledby={field("status-label")}>
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="awaiting">{m.awaiting()}</SelectItem>
              <SelectItem value="shipped">{m.shipped()}</SelectItem>
              <SelectItem value="delivered">{m.delivered()}</SelectItem>
            </SelectContent>
          </Select>
        </div>
        <div className="flex flex-col gap-1">
          <Label htmlFor={field("carrier")}>{m.carrier()}</Label>
          <Input
            id={field("carrier")}
            list={field("carrier-names")}
            maxLength={120}
            value={carrier}
            onChange={(event) => setCarrier(event.target.value)}
          />
          <CarrierNames id={field("carrier-names")} />
        </div>
        <div className="flex flex-col gap-1">
          <Label htmlFor={field("tracking")}>{m.tracking_number()}</Label>
          <Input
            id={field("tracking")}
            maxLength={120}
            value={tracking}
            onChange={(event) => setTracking(event.target.value)}
          />
        </div>
      </div>
      <div className="flex justify-end">
        <Button type="submit" size="small" isLoading={save.isPending}>
          {m.save_shipment()}
        </Button>
      </div>
    </form>
  )
}
