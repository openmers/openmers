import { Button, Text, toast } from "@openmers/ui"
import { useMutation, useQueryClient } from "@tanstack/react-query"
import { Link, useNavigate } from "@tanstack/react-router"
import { rpc } from "../../lib/api"
import { toApiError } from "../../lib/apiError"

type Exchange = { draft: string; number: string; order: string | null }

/** Sends other goods for a return instead of the money, or leads to what is being sent. */
export function ReturnExchange({
  returnId,
  exchange,
  canStart,
  onStarted,
}: {
  returnId: string
  exchange: Exchange | null | undefined
  canStart: boolean
  onStarted: () => void
}) {
  const navigate = useNavigate()
  const queryClient = useQueryClient()
  const start = useMutation({
    mutationFn: () => rpc.admin.returns.exchange({ id: returnId }),
    onSuccess: async ({ draft }) => {
      onStarted()
      void queryClient.invalidateQueries({ queryKey: rpc.admin.draftOrders.key() })
      toast.success("Replacement prepared. Check the items, then order it.")
      await navigate({ to: "/orders/drafts/$draftId", params: { draftId: draft } })
    },
    onError: (error) => toast.error(toApiError(error).message),
  })
  if (exchange) {
    return (
      <Text size="small">
        A replacement is sent for this return, so it is not refunded:{" "}
        {exchange.order ? (
          <Link
            to="/orders/$orderId"
            params={{ orderId: exchange.order }}
            className="hover:underline"
          >
            open the new order
          </Link>
        ) : (
          <Link
            to="/orders/drafts/$draftId"
            params={{ draftId: exchange.draft }}
            className="hover:underline"
          >
            finish draft {exchange.number}
          </Link>
        )}
      </Text>
    )
  }
  if (!canStart) return null
  return (
    <Button
      type="button"
      size="small"
      variant="secondary"
      className="self-start"
      isLoading={start.isPending}
      onClick={() => start.mutate()}
    >
      Send a replacement instead of a refund
    </Button>
  )
}
