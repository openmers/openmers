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

/** Delete button with its question, for a content type and for an entry. */
export function DeleteContent({
  name,
  note,
  remove,
  onDone,
}: {
  name: string
  note: string
  remove: () => Promise<unknown>
  onDone?: () => void
}) {
  const queryClient = useQueryClient()
  const [open, setOpen] = useState(false)
  const run = useMutation({
    mutationFn: remove,
    onSuccess: () => {
      toast.success(m.deleted({ name }))
      setOpen(false)
      void queryClient.invalidateQueries({ queryKey: rpc.admin.contentTypes.key() })
      void queryClient.invalidateQueries({ queryKey: rpc.admin.contentEntries.key() })
      onDone?.()
    },
    onError: (error) => toast.error(toApiError(error).message),
  })
  return (
    <>
      <Button
        size="small"
        variant="danger"
        aria-label={m.delete_3({ name })}
        onClick={() => setOpen(true)}
      >
        <Trash2 aria-hidden />
        {m.delete()}
      </Button>
      <Prompt open={open} onOpenChange={setOpen}>
        <PromptContent>
          <PromptHeader>
            <PromptTitle>{m.delete_4({ name })}</PromptTitle>
            <PromptDescription>{note}</PromptDescription>
          </PromptHeader>
          <PromptFooter>
            <PromptCancel disabled={run.isPending}>{m.cancel()}</PromptCancel>
            <PromptAction isLoading={run.isPending} onClick={() => run.mutate()}>
              {m.delete()}
            </PromptAction>
          </PromptFooter>
        </PromptContent>
      </Prompt>
    </>
  )
}
