import { Alert, Button, prompt, Skeleton, toast } from "@openmers/ui"
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query"
import { useNavigate } from "@tanstack/react-router"
import { useState } from "react"
import { SettingsForm } from "../../components/SettingsForm"
import { rpc } from "../../lib/api"
import { toApiError } from "../../lib/apiError"
import { usePermissions } from "../../lib/permissions"
import { m } from "../../paraglide/messages.js"
import { NotFound } from "../shell/NotFound"
import { LaunchActions } from "./LaunchActions"
import { LaunchFields } from "./LaunchFields"
import { LaunchStatus } from "./LaunchStatus"
import { emptyLaunch, type Launch, readLaunch, toLaunchValues } from "./launchForm"
import { useLaunchChoices } from "./useLaunchChoices"

/** One launch, or a new one: written as a draft, then put on the calendar. */
export function LaunchPage({ launchId }: { launchId?: string }) {
  const canWrite = usePermissions().can("promotions:write")
  const query = useQuery({
    ...rpc.admin.launches.get.queryOptions({ input: { publicId: launchId ?? "" } }),
    enabled: launchId !== undefined,
  })
  if (!launchId) return canWrite ? <LaunchForm /> : <NotFound />
  if (query.error) return <Alert variant="error">{toApiError(query.error).message}</Alert>
  if (!query.data) return <Skeleton className="h-96 w-full" />
  // Keyed by its last change: a step or a save starts the form from the server's copy.
  return <LaunchForm key={query.data.updatedAt} launch={query.data} />
}

function LaunchForm({ launch }: { launch?: Launch }) {
  const canWrite = usePermissions().can("promotions:write")
  const navigate = useNavigate()
  const queryClient = useQueryClient()
  const choices = useLaunchChoices()
  const [start] = useState(() => (launch ? toLaunchValues(launch) : emptyLaunch))
  const [values, setValues] = useState(start)
  const [error, setError] = useState<string | null>(null)
  const dirty = JSON.stringify(values) !== JSON.stringify(start)
  const draft = !launch || launch.status === "draft"
  const refresh = () => queryClient.invalidateQueries({ queryKey: rpc.admin.launches.key() })
  const onError = (failure: unknown) => setError(toApiError(failure).message)

  const save = useMutation({
    mutationFn: (input: ReturnType<typeof readLaunch>["input"]) =>
      launch
        ? rpc.admin.launches.update({ publicId: launch.publicId, ...input })
        : rpc.admin.launches.create(input),
    onSuccess: ({ publicId }) => {
      toast.success(m.launch_saved())
      void refresh()
      if (!launch) {
        const params = { launchId: publicId }
        void navigate({ to: "/launches/$launchId", params, ignoreBlocker: true })
      }
    },
    onError,
  })
  const remove = useMutation({
    mutationFn: (publicId: string) => rpc.admin.launches.delete({ publicId }),
    onSuccess: async () => {
      toast.success(m.launch_deleted())
      await navigate({ to: "/launches", ignoreBlocker: true })
      void queryClient.invalidateQueries({ queryKey: rpc.admin.launches.list.key() })
    },
    onError,
  })

  function submit() {
    const { input, problem } = readLaunch(values)
    setError(problem)
    if (!problem) save.mutate(input)
  }
  const deletable = launch && canWrite && (draft || launch.status === "ended")

  return (
    <SettingsForm
      title={launch ? launch.name : m.new_launch()}
      hint={launch?.status === "scheduled" ? m.launch_locked() : launch ? null : m.launches_hint()}
      action={
        launch ? (
          <>
            <LaunchStatus status={launch.status} />
            {canWrite ? <LaunchActions launch={launch} disabled={dirty} /> : null}
            {deletable ? (
              <Button
                type="button"
                size="small"
                variant="danger"
                disabled={remove.isPending}
                onClick={async () => {
                  const title = m.delete_2({ name: launch.name })
                  const description = m.this_cannot_be_undone()
                  if (await prompt({ title, description, confirmText: m.delete() })) {
                    remove.mutate(launch.publicId)
                  }
                }}
              >
                {m.delete()}
              </Button>
            ) : null}
          </>
        ) : null
      }
      closeTo="/launches"
      canSave={canWrite && draft}
      dirty={dirty}
      isPending={save.isPending}
      saveLabel={m.save_draft()}
      noValidate
      onSave={submit}
    >
      {error ? <Alert variant="error">{error}</Alert> : null}
      {choices.error ? <Alert variant="error">{toApiError(choices.error).message}</Alert> : null}
      {choices.isLoading ? (
        <Skeleton className="h-96" />
      ) : (
        <LaunchFields value={values} choices={choices} waiting={draft} onChange={setValues} />
      )}
    </SettingsForm>
  )
}
