import {
  Button,
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
  toast,
} from "@openmers/ui"
import { Clock, Copy, ExternalLink } from "@openmers/ui/icons"
import { useMutation, useQueryClient } from "@tanstack/react-query"
import { useNavigate } from "@tanstack/react-router"
import { useState } from "react"
import { rpc } from "../../lib/api"
import { toApiError } from "../../lib/apiError"
import { usePermissions } from "../../lib/permissions"
import { m } from "../../paraglide/messages.js"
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
      toast.success(m.draft_made_from_this_order())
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
      toast.success(m.link_copied_whoever_has_it_sees_this_order())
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
            {m.more()}
          </Button>
        </DropdownMenuTrigger>
        <DropdownMenuContent align="end">
          <DropdownMenuItem onSelect={() => duplicate.mutate()}>
            <Copy aria-hidden />
            {m.duplicate_as_a_draft()}
          </DropdownMenuItem>
          {canHold ? (
            <DropdownMenuItem onSelect={() => setHolding(true)}>
              <Clock aria-hidden />
              {m.put_shipping_on_hold()}
            </DropdownMenuItem>
          ) : null}
          <DropdownMenuItem onSelect={() => page.mutate("open")}>
            <ExternalLink aria-hidden />
            {m.open_the_customers_page()}
          </DropdownMenuItem>
          <DropdownMenuItem onSelect={() => page.mutate("copy")}>
            <Copy aria-hidden />
            {m.copy_link_to_the_customers_page()}
          </DropdownMenuItem>
        </DropdownMenuContent>
      </DropdownMenu>
      {holding ? <HoldDialog orderId={order.id} onClose={() => setHolding(false)} /> : null}
    </>
  )
}
