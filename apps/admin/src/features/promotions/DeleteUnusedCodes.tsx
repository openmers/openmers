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

/** Takes back every one-time code that was not used yet, after confirmation. */
export function DeleteUnusedCodes({ publicId, unused }: { publicId: string; unused: number }) {
  const queryClient = useQueryClient()
  const [open, setOpen] = useState(false)
  const remove = useMutation({
    mutationFn: () => rpc.admin.promotions.deleteCodes({ publicId }),
    onSuccess: ({ deleted }) => {
      toast.success(`${deleted} codes deleted`)
      setOpen(false)
      void queryClient.invalidateQueries({ queryKey: rpc.admin.promotions.key() })
    },
    onError: (error) => toast.error(toApiError(error).message),
  })
  return (
    <>
      <Button type="button" size="small" variant="secondary" onClick={() => setOpen(true)}>
        Delete unused codes
      </Button>
      <Prompt variant="danger" open={open} onOpenChange={setOpen}>
        <PromptContent>
          <PromptHeader>
            <PromptTitle>Delete {unused} unused codes?</PromptTitle>
            <PromptDescription>
              Customers who were given one can no longer use it. This cannot be undone.
            </PromptDescription>
          </PromptHeader>
          <PromptFooter>
            <PromptCancel disabled={remove.isPending}>Cancel</PromptCancel>
            <PromptAction isLoading={remove.isPending} onClick={() => remove.mutate()}>
              Delete codes
            </PromptAction>
          </PromptFooter>
        </PromptContent>
      </Prompt>
    </>
  )
}
