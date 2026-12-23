import { Alert, Button, prompt, Text, toast } from "@openmers/ui"
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query"
import { rpc } from "../../lib/api"
import { usePermissions } from "../../lib/permissions"
import { serverErrorMessage } from "../apps/appsForm"
import { MailEvents } from "./MailEvents"

type Summary = { name: string; from: string; host: string }

/** Which outside service sends the shop's e-mail, and the switch to the one that was just tried. */
export function MailService() {
  const { canGlobal } = usePermissions()
  const queryClient = useQueryClient()
  const query = useQuery(rpc.admin.notifications.list.queryOptions())
  const done = (text: string) => () => {
    toast.success(text)
    void queryClient.invalidateQueries({ queryKey: rpc.admin.notifications.list.key() })
  }
  const onError = (error: unknown) => toast.error(serverErrorMessage(error))
  const use = useMutation({
    mutationFn: (service: Summary) => rpc.admin.notifications.service.use(service),
    onSuccess: done("E-mail now goes out through this service"),
    onError,
  })
  const stop = useMutation({
    mutationFn: () => rpc.admin.notifications.service.stop({}),
    onSuccess: done("This service no longer sends your e-mail"),
    onError,
  })
  if (!query.data || !canGlobal("apps:write")) return null
  const { active, tried } = query.data.service
  return (
    <div className="flex max-w-2xl flex-col gap-3">
      {tried ? (
        <Alert variant="info">
          <Text size="small">
            A test e-mail went out through {tried.name} ({tried.host}) from {tried.from}. If it
            arrived, you can send all e-mail this way.
          </Text>
          <Button
            type="button"
            size="small"
            className="mt-2"
            isLoading={use.isPending}
            onClick={() => use.mutate(tried)}
          >
            Send all e-mail through {tried.name}
          </Button>
        </Alert>
      ) : null}
      <div className="flex flex-wrap items-center gap-2 rounded-lg border bg-card p-4">
        <div className="flex min-w-0 flex-1 flex-col gap-1">
          <Text weight="plus">
            {active ? `E-mail goes out through ${active.name}` : "Sending service"}
          </Text>
          <Text size="small" className="break-words text-muted-foreground">
            {active
              ? `From ${active.from}, sent by ${active.host}`
              : "To use a service of your own, ask the agent, for example: connect Resend and send our e-mail through it."}
          </Text>
        </div>
        {active ? (
          <Button
            type="button"
            size="small"
            variant="secondary"
            isLoading={stop.isPending}
            onClick={async () => {
              const ok = await prompt({
                title: `Stop sending through ${active.name}?`,
                description:
                  "E-mail goes back to the sender your server is set up with. Without one, no e-mail is sent.",
                confirmText: "Stop",
              })
              if (ok) stop.mutate()
            }}
          >
            Stop
          </Button>
        ) : null}
      </div>
      {query.data.emailConfigured ? <MailEvents service={active?.name ?? null} /> : null}
    </div>
  )
}
