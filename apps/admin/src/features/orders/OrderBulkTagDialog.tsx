import {
  Input,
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

export type OrderBulkTagAction = "add" | "remove"

type Counts = { changed: number; unchanged: number; missing: number; skipped: number }

const plural = (n: number) => `${n} order${n === 1 ? "" : "s"}`

function summary(action: OrderBulkTagAction, counts: Counts): string {
  const parts = [`${action === "add" ? "Tagged" : "Untagged"} ${plural(counts.changed)}`]
  if (counts.unchanged > 0) parts.push(`${counts.unchanged} unchanged`)
  if (counts.skipped > 0) parts.push(`${counts.skipped} skipped`)
  if (counts.missing > 0) parts.push(`${counts.missing} not found`)
  return parts.join(", ")
}

/** Asks for one tag and adds it to / removes it from the selected orders. */
export function OrderBulkTagDialog({
  action,
  orderIds,
  onClose,
  onDone,
}: {
  action: OrderBulkTagAction | null
  orderIds: string[]
  onClose: () => void
  onDone: () => void
}) {
  const queryClient = useQueryClient()
  const [tag, setTag] = useState("")
  const bulk = useMutation({
    mutationFn: (input: { action: OrderBulkTagAction; tag: string }) =>
      rpc.admin.orders.tags.bulk({ ...input, orderIds }),
    onSuccess: (counts, input) => {
      toast.success(summary(input.action, counts))
      setTag("")
      onDone()
      void queryClient.invalidateQueries({ queryKey: rpc.admin.orders.list.key() })
    },
    onError: (error) => toast.error(toApiError(error).message),
  })

  return (
    <Prompt
      variant="confirmation"
      open={action !== null}
      onOpenChange={(open) => {
        if (!open) onClose()
      }}
    >
      <PromptContent>
        <PromptHeader>
          <PromptTitle>{action === "remove" ? "Remove tag" : "Add tag"}</PromptTitle>
          <PromptDescription>
            {action === "remove" ? "Remove a tag from" : "Add a tag to"} {plural(orderIds.length)}.
          </PromptDescription>
        </PromptHeader>
        <div className="px-5 pb-4">
          <Input
            aria-label="Order tag"
            placeholder="e.g. urgent"
            maxLength={64}
            value={tag}
            onChange={(event) => setTag(event.target.value)}
          />
        </div>
        <PromptFooter>
          <PromptCancel>Cancel</PromptCancel>
          <PromptAction
            disabled={tag.trim().length === 0 || bulk.isPending}
            onClick={() => action && bulk.mutate({ action, tag })}
          >
            {action === "remove" ? "Remove tag" : "Add tag"}
          </PromptAction>
        </PromptFooter>
      </PromptContent>
    </Prompt>
  )
}
