import { Alert, Button, Container, Input, Label, Skeleton, Text, toast } from "@openmers/ui"
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query"
import { useState } from "react"
import { SettingsPage, SwitchRow } from "../../components/SettingsPage"
import { rpc } from "../../lib/api"
import { toApiError } from "../../lib/apiError"
import { usePermissions } from "../../lib/permissions"
import { m } from "../../paraglide/messages.js"

type Settings = { enabled: boolean; delayHours: number }

/** Settings → Abandoned cart reminder: one e-mail per abandoned cart in the current channel. */
export function CartReminderSettingsPage() {
  const query = useQuery(rpc.admin.carts.reminder.get.queryOptions())

  if (query.error) return <Alert variant="error">{toApiError(query.error).message}</Alert>
  if (!query.data) return <Skeleton className="h-32 w-full" />

  return (
    <SettingsPage title={m.abandoned_cart_reminder()}>
      {/* Keyed by the saved values so a reload restarts the form from the server copy. */}
      <CartReminderForm key={`${query.data.enabled}-${query.data.delayHours}`} saved={query.data} />
    </SettingsPage>
  )
}

function CartReminderForm({ saved }: { saved: Settings }) {
  const queryClient = useQueryClient()
  const { can } = usePermissions()
  const canWrite = can("settings:write")
  const [enabled, setEnabled] = useState(saved.enabled)
  const [delay, setDelay] = useState(String(saved.delayHours))

  const delayHours = Number(delay)
  const delayValid = Number.isInteger(delayHours) && delayHours >= 1 && delayHours <= 168
  const dirty = enabled !== saved.enabled || delayHours !== saved.delayHours

  const save = useMutation({
    mutationFn: () => rpc.admin.carts.reminder.update({ enabled, delayHours }),
    onSuccess: () => {
      toast.success(m.cart_reminder_settings_saved())
      void queryClient.invalidateQueries({ queryKey: rpc.admin.carts.reminder.get.key() })
    },
    onError: (error) => toast.error(toApiError(error).message),
  })

  return (
    <Container className="flex flex-col gap-4">
      <SwitchRow
        label={m.send_abandoned_cart_reminders()}
        hint={m.sends_one_e_mail_to_a_customer_after_delay()}
        checked={enabled}
        disabled={!canWrite || save.isPending}
        onChange={setEnabled}
      />
      <div className="flex flex-col gap-1">
        <Label htmlFor="cart-reminder-delay">{m.delay_hours()}</Label>
        <Input
          id="cart-reminder-delay"
          type="number"
          min={1}
          max={168}
          value={delay}
          disabled={!canWrite || save.isPending}
          aria-invalid={!delayValid}
          aria-describedby={delayValid ? undefined : "cart-reminder-delay-error"}
          onChange={(event) => setDelay(event.target.value)}
        />
        {delayValid ? null : (
          <Text
            id="cart-reminder-delay-error"
            role="alert"
            size="small"
            className="text-destructive"
          >
            {m.enter_a_whole_number_of_hours_between_1()}
          </Text>
        )}
      </div>
      {canWrite ? (
        <div className="flex justify-end">
          <Button
            type="button"
            isLoading={save.isPending}
            disabled={!dirty || !delayValid}
            onClick={() => save.mutate()}
          >
            {m.save()}
          </Button>
        </div>
      ) : null}
    </Container>
  )
}
