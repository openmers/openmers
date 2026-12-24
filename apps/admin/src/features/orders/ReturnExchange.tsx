import { Button, Text, toast } from "@openmers/ui"
import { useMutation, useQueryClient } from "@tanstack/react-query"
import { Link, useNavigate } from "@tanstack/react-router"
import { rpc } from "../../lib/api"
import { toApiError } from "../../lib/apiError"
import { m } from "../../paraglide/messages.js"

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
      toast.success(m.replacement_prepared_check_the_items_then_order_it())
      await navigate({ to: "/orders/drafts/$draftId", params: { draftId: draft } })
    },
    onError: (error) => toast.error(toApiError(error).message),
  })
  if (exchange) {
    return (
      <Text size="small">
        {m.a_replacement_is_sent_for_this_return_so()}{" "}
        {exchange.order ? (
          <Link
            to="/orders/$orderId"
            params={{ orderId: exchange.order }}
            className="hover:underline"
          >
            {m.open_the_new_order()}
          </Link>
        ) : (
          <Link
            to="/orders/drafts/$draftId"
            params={{ draftId: exchange.draft }}
            className="hover:underline"
          >
            {m.finish_draft({ number: exchange.number })}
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
      {m.send_a_replacement_instead_of_a_refund()}
    </Button>
  )
}
