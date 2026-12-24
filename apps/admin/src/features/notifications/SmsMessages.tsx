import { LOCALES } from "@openmers/contract"
import { Alert, Heading, Switch, Text, toast } from "@openmers/ui"
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query"
import { rpc } from "../../lib/api"
import { toApiError } from "../../lib/apiError"
import { usePermissions } from "../../lib/permissions"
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
      <Heading level="h3">SMS to the buyer</Heading>
      {query.data.smsConfigured ? (
        <Text size="small" className="text-muted-foreground">
          Goes to the phone number of the delivery address. Your SMS provider charges for each
          message.
        </Text>
      ) : (
        <Alert variant="info">
          SMS is not set up, so none is sent. It needs a NetGSM account: set OPENMERS_NETGSM_API_KEY
          and OPENMERS_SMS_FROM on the server.
        </Alert>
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
          <div className="ml-auto flex items-center gap-2">
            <Switch
              aria-label={`Send SMS: ${NOTIFICATION_LABELS[type]}`}
              checked={enabled}
              disabled={!can("settings:write") || update.isPending}
              onCheckedChange={(checked) => update.mutate({ type, enabled: checked })}
            />
            <Text size="small">{enabled ? "Enabled" : "Disabled"}</Text>
          </div>
        </div>
      ))}
    </div>
  )
}
