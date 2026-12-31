import { APP_STORE_URL } from "@openmers/contract/appFiles"
import { Alert, Button, toast } from "@openmers/ui"
import { RefreshCw } from "@openmers/ui/icons"
import { useMutation, useQueryClient } from "@tanstack/react-query"
import { useNavigate } from "@tanstack/react-router"
import { rpc } from "../../lib/api"
import { usePermissions } from "../../lib/permissions"
import { m } from "../../paraglide/messages.js"
import { appStoreError } from "./appStoreError"
import type { DraftReview } from "./types"

type Source = NonNullable<DraftReview["source"]>

/** To the page of the app in the store. */
export function SourceLink({ source }: { source: Source }) {
  return (
    <a
      href={`${APP_STORE_URL}/${source.app}`}
      target="_blank"
      rel="noreferrer"
      className="text-sm text-link hover:underline"
    >
      {m.from_app_store(source)}
    </a>
  )
}

/** Says whose code a draft holds, and whether it still is what was approved. */
export function DraftSource({ review }: { review: DraftReview }) {
  const { source, revision } = review
  if (!source) return null
  return revision > 0 ? (
    <Alert variant="warning">{m.draft_changed_since_store(source)}</Alert>
  ) : (
    <Alert variant="info">
      {m.draft_from_app_store(source)}
      {review.liveVersion === null ? null : ` ${m.update_waits_for_you()}`}
    </Alert>
  )
}

/** Takes a newer version from the store now; the shop does it once a day by itself. */
export function CheckForUpdate({ appKey }: { appKey: string }) {
  const { canGlobal } = usePermissions()
  const queryClient = useQueryClient()
  const navigate = useNavigate()
  const look = useMutation({
    mutationFn: () => rpc.admin.storeApps.drafts.update({ key: appKey }),
    onSuccess: ({ id, version }) => {
      void queryClient.invalidateQueries({ queryKey: rpc.admin.storeApps.key() })
      if (id) void navigate({ to: "/settings/apps/drafts/$draftId", params: { draftId: id } })
      else toast.success(version ? m.app_was_updated({ version }) : m.app_is_up_to_date())
    },
    onError: (error) => toast.error(appStoreError(error)),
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
      <RefreshCw aria-hidden />
      {m.check_for_updates()}
    </Button>
  )
}
