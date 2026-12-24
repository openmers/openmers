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
import { m } from "../../paraglide/messages.js"

export type BulkTagAction = "add" | "remove"

type Counts = { changed: number; unchanged: number; missing: number; skipped: number }

const plural = (n: number) => m.customers_2({ count: n })

function summary(action: BulkTagAction, counts: Counts): string {
  const parts = [`${action === "add" ? m.tagged() : m.untagged()} ${plural(counts.changed)}`]
  if (counts.unchanged > 0) parts.push(m.unchanged({ unchanged: counts.unchanged }))
  if (counts.skipped > 0) parts.push(m.skipped_3({ skipped: counts.skipped }))
  if (counts.missing > 0) parts.push(m.not_found({ missing: counts.missing }))
  return parts.join(", ")
}

/** Asks for one tag and adds it to / removes it from the selected customers. */
export function CustomerBulkTagDialog({
  action,
  customerIds,
  onClose,
  onDone,
}: {
  action: BulkTagAction | null
  customerIds: string[]
  onClose: () => void
  onDone: () => void
}) {
  const queryClient = useQueryClient()
  const [tag, setTag] = useState("")
  const bulk = useMutation({
    mutationFn: (input: { action: BulkTagAction; tag: string }) =>
      rpc.admin.customers.tags.bulk({ ...input, customerIds }),
    onSuccess: (counts, input) => {
      toast.success(summary(input.action, counts))
      setTag("")
      onDone()
      void queryClient.invalidateQueries({ queryKey: rpc.admin.customers.tags.list.key() })
      void queryClient.invalidateQueries({ queryKey: rpc.admin.customers.list.key() })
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
          <PromptTitle>{action === "remove" ? m.remove_tag() : m.add_tag()}</PromptTitle>
          <PromptDescription>
            {action === "remove" ? m.remove_a_tag_from() : m.add_a_tag_to()}{" "}
            {plural(customerIds.length)}.
          </PromptDescription>
        </PromptHeader>
        <div className="px-5 pb-4">
          <Input
            aria-label={m.tag()}
            placeholder={m.e_g_vip()}
            value={tag}
            maxLength={40}
            onChange={(event) => setTag(event.target.value)}
          />
        </div>
        <PromptFooter>
          <PromptCancel>{m.cancel()}</PromptCancel>
          <PromptAction
            disabled={tag.trim().length === 0 || bulk.isPending}
            onClick={() => action && bulk.mutate({ action, tag })}
          >
            {action === "remove" ? m.remove_tag() : m.add_tag()}
          </PromptAction>
        </PromptFooter>
      </PromptContent>
    </Prompt>
  )
}
