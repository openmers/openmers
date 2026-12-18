import {
  Button,
  Prompt,
  PromptAction,
  PromptCancel,
  PromptContent,
  PromptDescription,
  PromptFooter,
  PromptHeader,
  PromptTitle,
  toast,
} from "@openmers/ui"
import { useMutation, useQueryClient } from "@tanstack/react-query"
import { useState } from "react"
import { rpc } from "../../lib/api"
import { toApiError } from "../../lib/apiError"

/** Voids one active gift card after confirmation and refreshes the list. */
export function VoidGiftCardButton({ id }: { id: string }) {
  const queryClient = useQueryClient()
  const [open, setOpen] = useState(false)
  const voidCard = useMutation({
    mutationFn: () => rpc.admin.giftCards.void({ id }),
    onSuccess: () => {
      toast.success("Gift card voided")
      setOpen(false)
      void queryClient.invalidateQueries({ queryKey: rpc.admin.giftCards.key() })
    },
    onError: (error) => toast.error(toApiError(error).message),
  })

  return (
    <>
      <Button
        type="button"
        size="small"
        variant="secondary"
        disabled={voidCard.isPending}
        onClick={() => {
          voidCard.reset()
          setOpen(true)
        }}
      >
        Void
      </Button>
      <Prompt variant="danger" open={open} onOpenChange={setOpen}>
        <PromptContent>
          <PromptHeader>
            <PromptTitle>Void gift card?</PromptTitle>
            <PromptDescription>
              The remaining balance can no longer be redeemed. This cannot be undone.
            </PromptDescription>
          </PromptHeader>
          <PromptFooter>
            <PromptCancel disabled={voidCard.isPending}>Cancel</PromptCancel>
            <PromptAction isLoading={voidCard.isPending} onClick={() => voidCard.mutate()}>
              Void
            </PromptAction>
          </PromptFooter>
        </PromptContent>
      </Prompt>
    </>
  )
}
