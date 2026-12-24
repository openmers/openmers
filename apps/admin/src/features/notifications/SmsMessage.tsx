import { Alert, cn, Heading, Switch, Text, toast } from "@openmers/ui"
import { useMutation, useQueryClient } from "@tanstack/react-query"
import { rowCardClass } from "../../components/LinkRows"
import { rpc } from "../../lib/api"
import { toApiError } from "../../lib/apiError"
import { usePermissions } from "../../lib/permissions"
import { m } from "../../paraglide/messages.js"
import { NOTIFICATION_LABELS } from "./notificationTypes"

type Message = Awaited<ReturnType<typeof rpc.admin.notifications.list>>["sms"][number]

/** The message to the buyer's phone beside the mail; its text is fixed, it can be turned off. */
export function SmsMessage({ message, configured }: { message: Message; configured: boolean }) {
  const { type, enabled, sample } = message
  const queryClient = useQueryClient()
  const canWrite = usePermissions().can("settings:write")
  const update = useMutation({
    mutationFn: (next: boolean) =>
      rpc.admin.notifications.settings.update({ type, enabled: next, channel: "sms" }),
    onSuccess: () =>
      queryClient.invalidateQueries({ queryKey: rpc.admin.notifications.list.key() }),
    onError: (error) => toast.error(toApiError(error).message),
  })
  return (
    <section className="flex flex-col gap-3">
      <div className="flex items-center gap-2">
        <Heading level="h2" className="me-auto">
          {m.sms_to_the_buyer()}
        </Heading>
        <Switch
          aria-label={m.send_sms({ label: NOTIFICATION_LABELS[type] })}
          checked={enabled}
          disabled={!canWrite || update.isPending}
          onCheckedChange={(next) => update.mutate(next)}
        />
      </div>
      {configured ? (
        <Text size="small" className="text-muted-foreground">
          {m.goes_to_the_phone_number_of_the_delivery()}
        </Text>
      ) : (
        <Alert variant="info">{m.sms_is_not_set_up_so_none_is()}</Alert>
      )}
      <div className={cn(rowCardClass, "flex flex-col gap-2 p-4")}>
        {Object.entries(sample).map(([lang, text]) => (
          <Text key={lang} size="small" className="break-words" lang={lang} dir="auto">
            {text}
          </Text>
        ))}
      </div>
    </section>
  )
}
