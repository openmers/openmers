import { Button, toast } from "@openmers/ui"
import { useMutation, useQueryClient } from "@tanstack/react-query"
import { rpc } from "../../lib/api"
import { toApiError } from "../../lib/apiError"

/** Voids one active gift card and refreshes the list. */
export function VoidGiftCardButton({ id }: { id: string }) {
  const queryClient = useQueryClient()
  const voidCard = useMutation({
    mutationFn: () => rpc.admin.giftCards.void({ id }),
    onSuccess: () => {
      toast.success("Gift card voided")
      void queryClient.invalidateQueries({ queryKey: rpc.admin.giftCards.key() })
    },
    onError: (error) => toast.error(toApiError(error).message),
  })

  return (
    <Button
      type="button"
      size="small"
      variant="secondary"
      disabled={voidCard.isPending}
      onClick={() => voidCard.mutate()}
    >
      Void
    </Button>
  )
}
