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

const plural = (n: number) => m.products_2({ count: n })

/** Confirms and soft-deletes the selected products; failures are reported through `onError`. */
export function ProductBulkDelete({
  items,
  onDone,
  onError,
}: {
  items: { publicId: string; version: number }[]
  onDone: () => void
  onError: (message: string | null) => void
}) {
  const queryClient = useQueryClient()
  const [open, setOpen] = useState(false)
  const remove = useMutation({
    mutationFn: () => rpc.admin.products.deleteMany({ items }),
    onMutate: () => onError(null),
    onSuccess: (results) => {
      const failed = results.filter((result) => !result.ok)
      const deleted = results.length - failed.length
      if (deleted > 0) toast.success(m.deleted_2({ deleted: plural(deleted) }))
      // Usually a version conflict (changed since the list loaded); the refetch below fixes it.
      if (failed.length > 0)
        onError(m.could_not_be_deleted_try_again({ count: plural(failed.length) }))
      onDone()
      void queryClient.invalidateQueries({ queryKey: rpc.admin.products.list.key() })
    },
    onError: (error) => onError(toApiError(error).message),
  })

  return (
    <>
      <Button
        type="button"
        size="small"
        variant="danger"
        disabled={items.length === 0 || remove.isPending}
        onClick={() => setOpen(true)}
      >
        <Trash2 aria-hidden />
        {m.delete_9({ detail: items.length > 0 ? ` (${items.length})` : "" })}
      </Button>
      <Prompt variant="danger" open={open} onOpenChange={setOpen}>
        <PromptContent>
          <PromptHeader>
            <PromptTitle>{m.delete_products()}</PromptTitle>
            <PromptDescription>
              {m.delete_and_their_variants_this_cannot_be_undone({ count: plural(items.length) })}
            </PromptDescription>
          </PromptHeader>
          <PromptFooter>
            <PromptCancel>{m.cancel()}</PromptCancel>
            <PromptAction onClick={() => remove.mutate()}>{m.delete()}</PromptAction>
          </PromptFooter>
        </PromptContent>
      </Prompt>
    </>
  )
}
