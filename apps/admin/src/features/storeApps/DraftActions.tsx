import { Button, prompt, toast } from "@openmers/ui"
import { useMutation, useQueryClient } from "@tanstack/react-query"
import { useNavigate } from "@tanstack/react-router"
import { rpc } from "../../lib/api"
import { m } from "../../paraglide/messages.js"
import { serverErrorMessage } from "../apps/appsForm"
import type { DraftReview } from "./types"
import { UploadApp } from "./UploadApp"

/** Only a person applies or discards a draft; what goes live is the revision on the screen. */
export function DraftActions({
  review,
  passOnFailure,
}: {
  review: DraftReview
  /** For its checkout rule: let orders through when the rule gives no answer. */
  passOnFailure: boolean
}) {
  const queryClient = useQueryClient()
  const navigate = useNavigate()
  const { drafts, key } = rpc.admin.storeApps
  const refresh = () => queryClient.invalidateQueries({ queryKey: key() })
  const onError = (error: unknown) => {
    toast.error(serverErrorMessage(error))
    void refresh()
  }
  const close = (message: string) => {
    toast.success(message)
    void refresh()
    void navigate({ to: "/settings/apps" })
  }
  const apply = useMutation({
    mutationFn: () => drafts.apply({ id: review.id, revision: review.revision, passOnFailure }),
    onSuccess: ({ version }) => close(m.version_is_live({ version })),
    onError,
  })
  const discard = useMutation({
    mutationFn: () => drafts.discard({ id: review.id }),
    onSuccess: () => close(m.draft_discarded()),
    onError,
  })
  const rebase = useMutation({
    mutationFn: () => drafts.rebase({ id: review.id }),
    onSuccess: ({ conflicts }) => {
      if (conflicts.length === 0) toast.success(m.the_draft_now_starts_from_the_live_version())
      else
        toast.warning(
          m.changed_on_both_sides_the_drafts_text_was({ conflicts: conflicts.join(", ") }),
        )
      void refresh()
    },
    onError,
  })
  const busy = apply.isPending || discard.isPending || rebase.isPending
  const ask = async (title: string, description: string, confirmText: string) =>
    prompt({ title, description, confirmText })
  return (
    <div className="flex flex-wrap justify-end gap-2">
      <UploadApp draft={review.id} />
      <Button
        type="button"
        variant="danger"
        disabled={busy}
        onClick={async () => {
          const text = m.its_files_and_the_data_it_saved_while()
          if (await ask(m.discard_this_draft(), text, m.discard())) discard.mutate()
        }}
      >
        {m.discard()}
      </Button>
      {review.outdated ? (
        <Button type="button" disabled={busy} onClick={() => rebase.mutate()}>
          {m.move_onto_the_live_version()}
        </Button>
      ) : (
        <Button
          type="button"
          disabled={busy || review.problems.length > 0}
          isLoading={apply.isPending}
          onClick={async () => {
            const { added } = review.permissions
            const text = added.length
              ? m.it_gets_new_rights_in_the_shop({ added: added.join(", ") })
              : m.it_gets_no_new_rights_in_the_shop()
            if (await ask(m.apply_2({ name: review.app.name }), text, m.apply())) apply.mutate()
          }}
        >
          {m.apply()}
        </Button>
      )}
    </div>
  )
}
