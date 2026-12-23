import { Button, prompt, toast } from "@openmers/ui"
import { useMutation, useQueryClient } from "@tanstack/react-query"
import { useNavigate } from "@tanstack/react-router"
import { rpc } from "../../lib/api"
import { serverErrorMessage } from "../apps/appsForm"
import type { DraftReview } from "./types"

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
    onSuccess: ({ version }) => close(`Version ${version} is live`),
    onError,
  })
  const discard = useMutation({
    mutationFn: () => drafts.discard({ id: review.id }),
    onSuccess: () => close("Draft discarded"),
    onError,
  })
  const rebase = useMutation({
    mutationFn: () => drafts.rebase({ id: review.id }),
    onSuccess: ({ conflicts }) => {
      if (conflicts.length === 0) toast.success("The draft now starts from the live version")
      else
        toast.warning(`Changed on both sides, the draft's text was kept: ${conflicts.join(", ")}`)
      void refresh()
    },
    onError,
  })
  const busy = apply.isPending || discard.isPending || rebase.isPending
  const ask = async (title: string, description: string, confirmText: string) =>
    prompt({ title, description, confirmText })
  return (
    <div className="flex flex-wrap justify-end gap-2">
      <Button
        type="button"
        variant="danger"
        disabled={busy}
        onClick={async () => {
          const text = "Its files and the data it saved while being tried are gone for good."
          if (await ask("Discard this draft?", text, "Discard")) discard.mutate()
        }}
      >
        Discard
      </Button>
      {review.outdated ? (
        <Button type="button" disabled={busy} onClick={() => rebase.mutate()}>
          Move onto the live version
        </Button>
      ) : (
        <Button
          type="button"
          disabled={busy || review.problems.length > 0}
          isLoading={apply.isPending}
          onClick={async () => {
            const { added } = review.permissions
            const text = added.length
              ? `It gets new rights in the shop: ${added.join(", ")}.`
              : "It gets no new rights in the shop."
            if (await ask(`Apply ${review.app.name}?`, text, "Apply")) apply.mutate()
          }}
        >
          Apply
        </Button>
      )}
    </div>
  )
}
