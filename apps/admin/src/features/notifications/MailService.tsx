import { Alert, Button, cn, prompt, Text, toast } from "@openmers/ui"
import { useMutation, useQueryClient } from "@tanstack/react-query"
import type { ReactNode } from "react"
import { rowCardClass } from "../../components/LinkRows"
import { rpc } from "../../lib/api"
import { usePermissions } from "../../lib/permissions"
import { m } from "../../paraglide/messages.js"
import { serverErrorMessage } from "../apps/appsForm"
import { MailEvents } from "./MailEvents"

type Summary = { name: string; from: string; host: string }
type NotificationList = Awaited<ReturnType<typeof rpc.admin.notifications.list>>

/** The sender's address, the outside service behind it and the switch to the one that was just tried. */
export function MailService({ data, children }: { data: NotificationList; children: ReactNode }) {
  const { canGlobal } = usePermissions()
  const queryClient = useQueryClient()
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
  const canWrite = canGlobal("apps:write")
  const { active, tried } = data.service
  return (
    <>
      {tried && canWrite ? (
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
      <div className={cn(rowCardClass, "flex flex-wrap items-center gap-2 p-4")}>
        <div className="flex min-w-0 flex-1 flex-col gap-1">
          <Text weight="plus">
            <bdi>{data.sender ?? m.no_sender_yet()}</bdi>
          </Text>
          <Text size="small" className="break-words text-muted-foreground">
            {active
              ? `${m.e_mail_goes_out_through({ name: active.name })} (${active.host})`
              : m.to_use_a_service_of_your_own_ask()}
          </Text>
        </div>
        {active && canWrite ? (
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
      {children}
      {data.emailConfigured && canWrite ? <MailEvents service={active?.name ?? null} /> : null}
    </>
  )
}
