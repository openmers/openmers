import { Badge, Button, Container, Heading, Hint, Input, Text, toast } from "@openmers/ui"
import { Plus, Trash2 } from "@openmers/ui/icons"
import { useMutation, useQueryClient } from "@tanstack/react-query"
import { useState } from "react"
import { rpc } from "../../lib/api"
import { toApiError } from "../../lib/apiError"
import { usePermissions } from "../../lib/permissions"
import { m } from "../../paraglide/messages.js"

/** Order tags: chips with remove, plus an add field. Writes only with `orders:write`. */
export function OrderTags({ id, tags = [] }: { id: string; tags?: string[] }) {
  const { can } = usePermissions()
  const canWrite = can("orders:write")
  const queryClient = useQueryClient()
  const [draft, setDraft] = useState("")
  const [draftError, setDraftError] = useState<string | null>(null)
  const invalidate = () =>
    void queryClient.invalidateQueries({
      queryKey: rpc.admin.orders.get.key({ input: { id } }),
    })
  const onError = (error: unknown) => toast.error(toApiError(error).message)

  const add = useMutation({
    mutationFn: () => rpc.admin.orders.tags.add({ orderId: id, tag: draft }),
    onSuccess: () => {
      setDraft("")
      setDraftError(null)
      invalidate()
    },
    onError: (error: unknown) => setDraftError(toApiError(error).message),
  })
  const remove = useMutation({
    mutationFn: (tag: string) => rpc.admin.orders.tags.remove({ orderId: id, tag }),
    onSuccess: invalidate,
    onError,
  })

  return (
    <Container className="flex flex-col gap-2">
      <Heading level="h3">{m.tags()}</Heading>
      <div className="flex flex-wrap items-center gap-2">
        {tags.length === 0 ? (
          <Text size="small" className="text-muted-foreground">
            {m.no_tags_yet()}
          </Text>
        ) : null}
        {tags.map((tag) => (
          <div key={tag} className="flex items-center gap-1">
            <Badge>{tag}</Badge>
            {canWrite ? (
              <Button
                type="button"
                size="small"
                variant="secondary"
                aria-label={m.remove_tag_2({ tag })}
                disabled={remove.isPending}
                onClick={() => remove.mutate(tag)}
              >
                <Trash2 aria-hidden />
                {m.remove_2()}
              </Button>
            ) : null}
          </div>
        ))}
      </div>
      {canWrite ? (
        <div className="flex flex-col gap-1">
          <div className="flex items-end gap-2">
            <Input
              aria-label={m.new_order_tag()}
              placeholder={m.e_g_urgent()}
              maxLength={64}
              aria-invalid={draftError ? true : undefined}
              aria-describedby={draftError ? "order-tag-error" : undefined}
              value={draft}
              onChange={(event) => {
                setDraft(event.target.value)
                setDraftError(null)
              }}
            />
            <Button
              type="button"
              size="small"
              className="shrink-0"
              disabled={add.isPending || draft.trim().length === 0}
              onClick={() => add.mutate()}
            >
              <Plus aria-hidden />
              {m.add_tag()}
            </Button>
          </div>
          {draftError ? (
            <Hint id="order-tag-error" variant="error" role="alert">
              {draftError}
            </Hint>
          ) : null}
        </div>
      ) : null}
    </Container>
  )
}
