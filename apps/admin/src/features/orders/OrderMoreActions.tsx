import {
  Button,
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
  toast,
} from "@openmers/ui"
import { useMutation, useQueryClient } from "@tanstack/react-query"
import { useNavigate } from "@tanstack/react-router"
import { useState } from "react"
import { rpc } from "../../lib/api"
import { toApiError } from "../../lib/apiError"
import { usePermissions } from "../../lib/permissions"
import { HoldDialog } from "./OrderHold"

type Order = {
  id: string
  state: string
  fulfillmentStatus: string
  hold?: { reason: string } | null
}

/** Less frequent things to do with an order; none of them changes its money. */
export function OrderMoreActions({ order }: { order: Order }) {
  const { can } = usePermissions()
  const navigate = useNavigate()
  const queryClient = useQueryClient()
  const [holding, setHolding] = useState(false)
  const onError = (error: unknown) => toast.error(toApiError(error).message)
  const duplicate = useMutation({
    mutationFn: () => rpc.admin.draftOrders.fromOrder({ order: order.id }),
    onSuccess: async ({ id }) => {
      void queryClient.invalidateQueries({ queryKey: rpc.admin.draftOrders.key() })
      toast.success("Draft made from this order")
      await navigate({ to: "/orders/drafts/$draftId", params: { draftId: id } })
    },
    onError,
  })
  const page = useMutation({
    mutationFn: (_use: "open" | "copy") => rpc.admin.orders.customerLink({ id: order.id }),
    onSuccess: async ({ url }, use) => {
      if (use === "open") {
        window.open(url, "_blank", "noopener")
        return
      }
      await navigator.clipboard.writeText(url)
      toast.success("Link copied. Whoever has it sees this order.")
    },
    onError,
  })

  if (!can("orders:write")) return null
  const canHold =
    !order.hold &&
    order.state === "placed" &&
    ["unfulfilled", "partially_fulfilled"].includes(order.fulfillmentStatus)
  return (
    <>
      <DropdownMenu>
        <DropdownMenuTrigger asChild>
          <Button
            type="button"
            size="small"
            variant="secondary"
            isLoading={duplicate.isPending || page.isPending}
          >
            More
          </Button>
        </DropdownMenuTrigger>
        <DropdownMenuContent align="end">
          <DropdownMenuItem onSelect={() => duplicate.mutate()}>
            Duplicate as a draft
          </DropdownMenuItem>
          {canHold ? (
            <DropdownMenuItem onSelect={() => setHolding(true)}>
              Put shipping on hold
            </DropdownMenuItem>
          ) : null}
          <DropdownMenuItem onSelect={() => page.mutate("open")}>
            Open the customer's page
          </DropdownMenuItem>
          <DropdownMenuItem onSelect={() => page.mutate("copy")}>
            Copy link to the customer's page
          </DropdownMenuItem>
        </DropdownMenuContent>
      </DropdownMenu>
      {holding ? <HoldDialog orderId={order.id} onClose={() => setHolding(false)} /> : null}
    </>
  )
}
