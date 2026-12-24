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
import { useMutation, useQueryClient } from "@tanstack/react-query"
import { useState } from "react"
import { rpc } from "../../lib/api"
import { toApiError } from "../../lib/apiError"
import { m } from "../../paraglide/messages.js"
import { CarrierNames } from "./CarrierNames"
import type { OrderRow } from "./orderColumns"

export type SendMode = "ship" | "deliver"
type Order = Pick<OrderRow, "id" | "number" | "buyer">

/** Ships or delivers the chosen orders one after the other; a refused order does not stop the rest. */
export function OrderSendDialog({
  mode,
  orders,
  onClose,
  onDone,
}: {
  mode: SendMode
  orders: Order[]
  onClose: () => void
  /** Every order went through. */
  onDone: () => void
}) {
  const queryClient = useQueryClient()
  const [carrier, setCarrier] = useState("")
  const [tracking, setTracking] = useState<Record<string, string>>({})
  /** `true` when done, else why it was refused. */
  const [results, setResults] = useState<Record<string, true | string>>({})
  const left = orders.filter((order) => results[order.id] !== true)

  const send = useMutation({
    mutationFn: async () => {
      let failed = 0
      for (const { id: orderId } of left) {
        let result: true | string = true
        try {
          if (mode === "deliver") await rpc.admin.fulfillments.deliverOrder({ orderId })
          else {
            await rpc.admin.fulfillments.shipOrder({
              orderId,
              carrier: carrier.trim() || undefined,
              trackingNumber: tracking[orderId]?.trim() || undefined,
            })
          }
        } catch (error) {
          failed++
          result = toApiError(error).message
        }
        setResults((all) => ({ ...all, [orderId]: result }))
      }
      return failed
    },
    onSuccess: (failed) => {
      void queryClient.invalidateQueries({ queryKey: rpc.admin.orders.key() })
      void queryClient.invalidateQueries({ queryKey: rpc.admin.fulfillments.key() })
      const done = m.of_orders_marked({
        count: left.length - failed,
        count2: left.length,
        detail: mode === "ship" ? "shipped" : "delivered",
      })
      if (failed > 0) toast.error(done)
      else {
        toast.success(done)
        onDone()
      }
    },
  })

  return (
    <FocusModal open onOpenChange={(open) => (open || send.isPending ? undefined : onClose())}>
      <FocusModalContent>
        <FocusModalHeader>
          <FocusModalTitle>
            {mode === "ship" ? m.ship_orders() : m.mark_as_delivered()}
          </FocusModalTitle>
        </FocusModalHeader>
        <FocusModalBody>
          <div className="flex flex-col gap-4">
            <Text size="small" className="text-muted-foreground">
              {mode === "ship"
                ? m.everything_left_on_these_orders_goes_out_and()
                : m.every_parcel_of_these_orders_that_is_on()}
            </Text>
            {mode === "ship" ? (
              <div className="flex flex-col gap-1">
                <Label htmlFor="send-carrier">{m.carrier()}</Label>
                <Input
                  id="send-carrier"
                  maxLength={120}
                  list="send-carrier-names"
                  value={carrier}
                  onChange={(event) => setCarrier(event.target.value)}
                />
                <CarrierNames id="send-carrier-names" />
              </div>
            ) : null}
            <ul className="flex flex-col gap-3">
              {orders.map((order) => {
                const result = results[order.id]
                return (
                  <li key={order.id} className="flex flex-col gap-1">
                    <div className="flex items-center gap-3">
                      <Text size="small" className="flex-1">
                        {order.number}
                        {order.buyer ? ` · ${order.buyer}` : ""}
                      </Text>
                      {result === true ? (
                        <Text size="small">{mode === "ship" ? m.shipped() : m.delivered()}</Text>
                      ) : mode === "ship" ? (
                        <Input
                          className="w-56"
                          aria-label={m.tracking_number_of({ number: order.number })}
                          placeholder={m.tracking_number()}
                          maxLength={120}
                          value={tracking[order.id] ?? ""}
                          onChange={(event) =>
                            setTracking({ ...tracking, [order.id]: event.target.value })
                          }
                        />
                      ) : null}
                    </div>
                    {typeof result === "string" ? (
                      <Hint variant="error" role="alert">
                        {result}
                      </Hint>
                    ) : null}
                  </li>
                )
              })}
            </ul>
          </div>
        </FocusModalBody>
        <FocusModalFooter>
          <FocusModalClose asChild>
            <Button type="button" variant="secondary" disabled={send.isPending}>
              {m.close()}
            </Button>
          </FocusModalClose>
          <Button type="button" isLoading={send.isPending} onClick={() => send.mutate()}>
            {mode === "ship" ? m.ship_2() : m.mark_as_delivered()} ({left.length})
          </Button>
        </FocusModalFooter>
      </FocusModalContent>
    </FocusModal>
  )
}
