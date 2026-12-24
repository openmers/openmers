import { LOCALES } from "@openmers/contract"
import { Alert, Heading, Switch, Text, toast } from "@openmers/ui"
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query"
import { rpc } from "../../lib/api"
import { toApiError } from "../../lib/apiError"
import { usePermissions } from "../../lib/permissions"
import { m } from "../../paraglide/messages.js"
import { NOTIFICATION_LABELS } from "./notificationTypes"

/** Messages to the buyer's phone; the texts are fixed, each can be turned off. */
export function SmsMessages() {
  const queryClient = useQueryClient()
  const { can } = usePermissions()
  const query = useQuery(rpc.admin.notifications.list.queryOptions())
  const update = useMutation({
    mutationFn: (input: {
      type: "order_placed" | "order_shipped" | "order_ready" | "order_delivered"
      enabled: boolean
    }) => rpc.admin.notifications.settings.update({ ...input, channel: "sms" }),
    onSuccess: () =>
      void queryClient.invalidateQueries({ queryKey: rpc.admin.notifications.list.key() }),
    onError: (error) => toast.error(toApiError(error).message),
  })
  // the list above shows the loading and error states of the same query
  if (!query.data) return null

  return (
    <div className="flex max-w-2xl flex-col gap-3">
      <Heading level="h3">{m.sms_to_the_buyer()}</Heading>
      {query.data.smsConfigured ? (
        <Text size="small" className="text-muted-foreground">
          {m.goes_to_the_phone_number_of_the_delivery()}
        </Text>
      ) : (
        <Alert variant="info">{m.sms_is_not_set_up_so_none_is()}</Alert>
      )}
      {query.data.sms.map(({ type, enabled, sample }) => (
        <div key={type} className="flex items-center gap-3 rounded-lg border bg-card p-4">
          <div className="flex min-w-0 flex-col gap-1">
            <Text weight="plus">{NOTIFICATION_LABELS[type]}</Text>
            {LOCALES.map((lang) => (
              <Text
                key={lang}
                size="small"
                className="break-words text-muted-foreground"
                lang={lang}
                dir="auto"
              >
                {sample[lang]}
              </Text>
            ))}
          </div>
          <div className="ms-auto flex items-center gap-2">
            <Switch
              aria-label={m.send_sms({ label: NOTIFICATION_LABELS[type] })}
              checked={enabled}
              disabled={!can("settings:write") || update.isPending}
              onCheckedChange={(checked) => update.mutate({ type, enabled: checked })}
            />
            <Text size="small">{enabled ? m.enabled() : m.disabled()}</Text>
          </div>
        </div>
      ))}
    </div>
  )
}
