import { Alert, Button, Text, toast } from "@openmers/ui"
import { useMutation, useQueryClient } from "@tanstack/react-query"
import { useNavigate } from "@tanstack/react-router"
import { rpc } from "../../lib/api"
import { usePermissions } from "../../lib/permissions"
import { m } from "../../paraglide/messages.js"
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
      if (problems.length === 0) toast.success(m.nothing_wrong_found_with({ name: app.name }))
      else toast.error(problems.join("\n"))
      void refresh()
    },
    onError,
  })
  const repair = useMutation({
    mutationFn: async () => {
      const { id } = await agent.sessions.create({ title: m.repair({ name: app.name }) })
      const text = m.my_app_keeps_failing_find_out_why_and({ name: app.name, key: app.key })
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
        {m.not_used_for_60_days_if_you_no()}
      </Text>
    ) : null
  }
  return (
    <Alert variant="error">
      <Text size="small" className="break-words">
        {state === "stopped" ? m.it_failed_ten_times_in_a_row_so({ error: error ?? "" }) : error}
      </Text>
      {canGlobal("apps:write") ? (
        <div className="mt-2 flex flex-wrap gap-2">
          {can("agent:use") ? (
            <Button
              type="button"
              size="small"
              isLoading={repair.isPending}
              onClick={() => repair.mutate()}
            >
              {m.ask_the_agent_to_repair_it()}
            </Button>
          ) : null}
          <Button
            type="button"
            size="small"
            variant="secondary"
            isLoading={again.isPending}
            onClick={() => again.mutate()}
          >
            {state === "stopped" ? m.resume_and_check() : m.check_now()}
          </Button>
        </div>
      ) : null}
    </Alert>
  )
}
