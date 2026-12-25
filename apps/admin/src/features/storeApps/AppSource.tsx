import { Alert, Button, toast } from "@openmers/ui"
import { useMutation, useQueryClient } from "@tanstack/react-query"
import { useNavigate } from "@tanstack/react-router"
import { rpc } from "../../lib/api"
import { usePermissions } from "../../lib/permissions"
import { m } from "../../paraglide/messages.js"
import { githubErrorMessage } from "./githubError"
import type { DraftReview } from "./types"

type Source = NonNullable<DraftReview["source"]>

const placeOf = ({ repo, folder }: Source) => (folder ? `${repo}/${folder}` : repo)

/** The exact files that were read, not what the branch holds by now. */
const addressOf = ({ repo, commit, folder }: Source) =>
  encodeURI(`https://github.com/${repo}/tree/${commit}/${folder}`)

export function SourceLink({ source, label }: { source: Source; label?: string }) {
  return (
    <a
      href={addressOf(source)}
      target="_blank"
      rel="noreferrer"
      className="text-sm break-all text-link hover:underline"
    >
      {label ?? m.from_repository({ repo: placeOf(source) })}
    </a>
  )
}

/** Says whose code a draft holds, before anyone applies it. */
export function DraftSource({ review }: { review: DraftReview }) {
  const { source } = review
  if (!source) return null
  return (
    <Alert variant="info">
      {m.code_from_github({ repo: placeOf(source) })}{" "}
      {review.revision > 0 ? `${m.code_changed_since_github()} ` : null}
      <SourceLink source={source} label={m.see_code_on_github()} />
    </Alert>
  )
}

/** Looks for something new in the repository now; the shop does it once a day by itself. */
export function CheckForUpdate({ appKey }: { appKey: string }) {
  const { canGlobal } = usePermissions()
  const queryClient = useQueryClient()
  const navigate = useNavigate()
  const look = useMutation({
    mutationFn: () => rpc.admin.storeApps.drafts.update({ key: appKey }),
    onSuccess: ({ id }) => {
      void queryClient.invalidateQueries({ queryKey: rpc.admin.storeApps.key() })
      if (id) void navigate({ to: "/settings/apps/drafts/$draftId", params: { draftId: id } })
      else toast.success(m.app_is_up_to_date())
    },
    onError: (error) => toast.error(githubErrorMessage(error)),
  })
  if (!canGlobal("apps:write")) return null
  return (
    <Button
      type="button"
      size="small"
      variant="secondary"
      isLoading={look.isPending}
      onClick={() => look.mutate()}
    >
      {m.check_for_updates()}
    </Button>
  )
}
