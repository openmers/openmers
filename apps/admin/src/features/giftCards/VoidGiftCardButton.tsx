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
import { m } from "../../paraglide/messages.js"

/** Voids one active gift card after confirmation and refreshes the list. */
export function VoidGiftCardButton({ id }: { id: string }) {
  const queryClient = useQueryClient()
  const [open, setOpen] = useState(false)
  const voidCard = useMutation({
    mutationFn: () => rpc.admin.giftCards.void({ id }),
    onSuccess: () => {
      toast.success(m.gift_card_voided())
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
        {m.void()}
      </Button>
      <Prompt variant="danger" open={open} onOpenChange={setOpen}>
        <PromptContent>
          <PromptHeader>
            <PromptTitle>{m.void_gift_card()}</PromptTitle>
            <PromptDescription>
              {m.the_remaining_balance_can_no_longer_be_redeemed()}
            </PromptDescription>
          </PromptHeader>
          <PromptFooter>
            <PromptCancel disabled={voidCard.isPending}>{m.cancel()}</PromptCancel>
            <PromptAction isLoading={voidCard.isPending} onClick={() => voidCard.mutate()}>
              {m.void()}
            </PromptAction>
          </PromptFooter>
        </PromptContent>
      </Prompt>
    </>
  )
}
