import { Button, Text, Textarea, toast } from "@openmers/ui"
import { MessageCircle, Pencil, Trash2 } from "@openmers/ui/icons"
import { useMutation, useQueryClient } from "@tanstack/react-query"
import { useState } from "react"
import { rpc } from "../../lib/api"
import { toApiError } from "../../lib/apiError"
import { m } from "../../paraglide/messages.js"

export type ReviewReply = { body: string; repliedAt: number } | null

type Props = { reviewId: string; reply: ReviewReply }

/**
 * Inline store reply editor. Saving an empty body clears the reply; the API returns the updated
 * reply so the queue refetches instead of guessing locally.
 */
export function ReviewReplyControl({ reviewId, reply }: Props) {
  const queryClient = useQueryClient()
  const [open, setOpen] = useState(false)
  const current = reply?.body ?? ""
  const [draft, setDraft] = useState(current)

  const save = useMutation({
    mutationFn: (body: string) => rpc.admin.reviews.reply({ id: reviewId, body }),
    onSuccess: () => {
      toast.success(m.reply_saved())
      setOpen(false)
      void queryClient.invalidateQueries({ queryKey: rpc.admin.reviews.list.key() })
    },
    onError: (error) => toast.error(toApiError(error).message),
  })

  const trimmed = draft.trim()
  const unchanged = trimmed === current.trim()

  return (
    <div className="flex flex-col gap-2">
      {reply ? (
        <Text size="small" className="text-muted-foreground">
          {m.store_reply({ body: reply.body })}
        </Text>
      ) : null}
      <div className="flex flex-wrap gap-2">
        <Button
          type="button"
          size="small"
          variant="secondary"
          onClick={() => {
            setDraft(current)
            setOpen((value) => !value)
          }}
        >
          {reply ? <Pencil aria-hidden /> : <MessageCircle aria-hidden />}
          {reply ? m.edit_reply() : m.reply()}
        </Button>
        {reply ? (
          <Button
            type="button"
            size="small"
            variant="danger"
            isLoading={save.isPending && save.variables === ""}
            disabled={save.isPending}
            onClick={() => save.mutate("")}
          >
            <Trash2 aria-hidden />
            {m.remove_reply()}
          </Button>
        ) : null}
      </div>
      {open ? (
        <div className="flex flex-col gap-2">
          <Textarea
            aria-label={m.store_reply_2()}
            rows={3}
            maxLength={5000}
            placeholder={m.write_a_public_reply()}
            value={draft}
            onChange={(event) => setDraft(event.target.value)}
          />
          <div className="flex justify-end">
            <Button
              type="button"
              size="small"
              isLoading={save.isPending && save.variables !== ""}
              disabled={save.isPending || unchanged}
              onClick={() => save.mutate(trimmed)}
            >
              {m.save_reply()}
            </Button>
          </div>
        </div>
      ) : null}
    </div>
  )
}
