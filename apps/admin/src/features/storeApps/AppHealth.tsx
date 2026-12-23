import { Alert, Button, Text, toast } from "@openmers/ui"
import { useMutation, useQueryClient } from "@tanstack/react-query"
import { useNavigate } from "@tanstack/react-router"
import { rpc } from "../../lib/api"
import { usePermissions } from "../../lib/permissions"
import { serverErrorMessage } from "../apps/appsForm"

type StoreApp = Awaited<ReturnType<typeof rpc.admin.storeApps.list>>["items"][number]

/** What is wrong with a live app and the ways out: a repair by the agent, or another try. */
export function AppHealth({ app }: { app: StoreApp }) {
  const { can, canGlobal } = usePermissions()
  const queryClient = useQueryClient()
  const navigate = useNavigate()
  const { storeApps, agent } = rpc.admin
  const refresh = () => queryClient.invalidateQueries({ queryKey: storeApps.key() })
  const onError = (error: unknown) => toast.error(serverErrorMessage(error))
  const again = useMutation({
    mutationFn: async () => {
      if (app.health.state === "stopped")
        await storeApps.setEnabled({ key: app.key, enabled: true })
      return storeApps.check({ key: app.key })
    },
    onSuccess: ({ problems }) => {
      if (problems.length === 0) toast.success(`Nothing wrong found with ${app.name}`)
      else toast.error(problems.join("\n"))
      void refresh()
    },
    onError,
  })
  const repair = useMutation({
    mutationFn: async () => {
      const { id } = await agent.sessions.create({ title: `Repair ${app.name}` })
      const text = `My app "${app.name}" (${app.key}) keeps failing. Find out why and prepare a repair as a draft.`
      await agent.send({ sessionId: id, text })
      return id
    },
    onSuccess: (sessionId) => navigate({ to: "/s/$sessionId", params: { sessionId } }),
    onError,
  })
  const { state, error, unused } = app.health
  if (app.currentVersion === null || !app.enabled) return null
  if (state === "ok") {
    return unused ? (
      <Text size="small" className="text-muted-foreground">
        Not used for 60 days. If you no longer need it, pause it; its data stays.
      </Text>
    ) : null
  }
  return (
    <Alert variant="error" className="flex flex-col gap-2">
      <Text size="small" className="break-words">
        {state === "stopped"
          ? `It failed ten times in a row, so orders and the clock no longer start it. ${error ?? ""}`
          : error}
      </Text>
      {canGlobal("apps:write") ? (
        <div className="flex flex-wrap gap-2">
          {can("agent:use") ? (
            <Button
              type="button"
              size="small"
              isLoading={repair.isPending}
              onClick={() => repair.mutate()}
            >
              Ask the agent to repair it
            </Button>
          ) : null}
          <Button
            type="button"
            size="small"
            variant="secondary"
            isLoading={again.isPending}
            onClick={() => again.mutate()}
          >
            {state === "stopped" ? "Resume and check" : "Check now"}
          </Button>
        </div>
      ) : null}
    </Alert>
  )
}
