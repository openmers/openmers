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
import { Trash2 } from "@openmers/ui/icons"
import { useMutation, useQueryClient } from "@tanstack/react-query"
import { useState } from "react"
import { rpc } from "../../lib/api"
import { toApiError } from "../../lib/apiError"
import { m } from "../../paraglide/messages.js"

/** Takes back every one-time code that was not used yet, after confirmation. */
export function DeleteUnusedCodes({ publicId, unused }: { publicId: string; unused: number }) {
  const queryClient = useQueryClient()
  const [open, setOpen] = useState(false)
  const remove = useMutation({
    mutationFn: () => rpc.admin.promotions.deleteCodes({ publicId }),
    onSuccess: ({ deleted }) => {
      toast.success(m.codes_deleted({ deleted }))
      setOpen(false)
      void queryClient.invalidateQueries({ queryKey: rpc.admin.promotions.key() })
    },
    onError: (error) => toast.error(toApiError(error).message),
  })
  return (
    <>
      <Button type="button" size="small" variant="secondary" onClick={() => setOpen(true)}>
        <Trash2 aria-hidden />
        {m.delete_unused_codes()}
      </Button>
      <Prompt variant="danger" open={open} onOpenChange={setOpen}>
        <PromptContent>
          <PromptHeader>
            <PromptTitle>{m.delete_unused_codes_2({ unused })}</PromptTitle>
            <PromptDescription>{m.customers_who_were_given_one_can_no_longer()}</PromptDescription>
          </PromptHeader>
          <PromptFooter>
            <PromptCancel disabled={remove.isPending}>{m.cancel()}</PromptCancel>
            <PromptAction isLoading={remove.isPending} onClick={() => remove.mutate()}>
              {m.delete_codes()}
            </PromptAction>
          </PromptFooter>
        </PromptContent>
      </Prompt>
    </>
  )
}
