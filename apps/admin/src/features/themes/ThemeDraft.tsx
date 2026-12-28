import { Alert, Button, toast } from "@openmers/ui"
import { useMutation, useQueryClient } from "@tanstack/react-query"
import { rpc } from "../../lib/api"
import { m } from "../../paraglide/messages.js"
import { sameSettings, serverErrorMessage, type ThemeState } from "./themeForm"

/** What was saved but is not in the shop yet, with the two ways out: publish it or drop it. */
export function ThemeDraft({ state, canWrite }: { state: ThemeState; canWrite: boolean }) {
  const queryClient = useQueryClient()
  const { draft, published, version } = state.settings
  const themeId = state.theme?.id
  const done = (message: string) => {
    toast.success(message)
    void queryClient.invalidateQueries({ queryKey: rpc.admin.themes.key() })
  }
  const onError = (error: unknown) => {
    toast.error(serverErrorMessage(error))
    void queryClient.invalidateQueries({ queryKey: rpc.admin.themes.key() })
  }
  const publish = useMutation({
    mutationFn: (id: string) =>
      rpc.admin.themes.publishSettings({ themeId: id, expectedVersion: version }),
    onSuccess: () => done(m.theme_settings_published()),
    onError,
  })
  const drop = useMutation({
    mutationFn: (id: string) =>
      rpc.admin.themes.saveDraftSettings({
        themeId: id,
        settings: published,
        expectedVersion: version,
      }),
    onSuccess: () => done(m.the_draft_is_dropped()),
    onError,
  })
  // Publishing keeps the stored draft, so only one that differs from the live settings is waiting.
  if (!themeId || draft === null || sameSettings(draft, published)) return null
  const busy = publish.isPending || drop.isPending
  return (
    <Alert variant="info">
      <div className="flex flex-wrap items-center justify-between gap-3">
        {m.the_draft_is_not_in_the_shop_yet()}
        {canWrite ? (
          <div className="flex gap-2">
            <Button
              type="button"
              size="small"
              variant="secondary"
              disabled={busy}
              onClick={() => drop.mutate(themeId)}
            >
              {m.discard()}
            </Button>
            <Button
              type="button"
              size="small"
              isLoading={publish.isPending}
              disabled={busy}
              onClick={() => publish.mutate(themeId)}
            >
              {m.publish()}
            </Button>
          </div>
        ) : null}
      </div>
    </Alert>
  )
}
