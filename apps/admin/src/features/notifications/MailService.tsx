import { Alert, Button, prompt, Text, toast } from "@openmers/ui"
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query"
import { rpc } from "../../lib/api"
import { usePermissions } from "../../lib/permissions"
import { m } from "../../paraglide/messages.js"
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
    onSuccess: done(m.e_mail_now_goes_out_through_this_service()),
    onError,
  })
  const stop = useMutation({
    mutationFn: () => rpc.admin.notifications.service.stop({}),
    onSuccess: done(m.this_service_no_longer_sends_your_e_mail()),
    onError,
  })
  if (!query.data || !canGlobal("apps:write")) return null
  const { active, tried } = query.data.service
  return (
    <div className="flex max-w-2xl flex-col gap-3">
      {tried ? (
        <Alert variant="info">
          <Text size="small">
            {m.a_test_e_mail_went_out_through_from({
              name: tried.name,
              host: tried.host,
              from: tried.from,
            })}
          </Text>
          <Button
            type="button"
            size="small"
            className="mt-2"
            isLoading={use.isPending}
            onClick={() => use.mutate(tried)}
          >
            {m.send_all_e_mail_through({ name: tried.name })}
          </Button>
        </Alert>
      ) : null}
      <div className="flex flex-wrap items-center gap-2 rounded-lg border bg-card p-4">
        <div className="flex min-w-0 flex-1 flex-col gap-1">
          <Text weight="plus">
            {active ? m.e_mail_goes_out_through({ name: active.name }) : m.sending_service()}
          </Text>
          <Text size="small" className="break-words text-muted-foreground">
            {active
              ? m.from_sent_by({ from: active.from, host: active.host })
              : m.to_use_a_service_of_your_own_ask()}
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
                title: m.stop_sending_through({ name: active.name }),
                description: m.e_mail_goes_back_to_the_sender_your(),
                confirmText: m.stop_2(),
              })
              if (ok) stop.mutate()
            }}
          >
            {m.stop_2()}
          </Button>
        ) : null}
      </div>
      {query.data.emailConfigured ? <MailEvents service={active?.name ?? null} /> : null}
    </div>
  )
}
