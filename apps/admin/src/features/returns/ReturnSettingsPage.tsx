import {
  Alert,
  Button,
  Container,
  Heading,
  Hint,
  Input,
  Label,
  Skeleton,
  Switch,
  Text,
  Textarea,
  toast,
} from "@openmers/ui"
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query"
import { type FormEvent, useState } from "react"
import { rpc } from "../../lib/api"
import { toApiError } from "../../lib/apiError"
import { usePermissions } from "../../lib/permissions"
import { m } from "../../paraglide/messages.js"
import {
  fromRuleValues,
  type ReturnRules,
  ReturnRulesFields,
  toRuleValues,
} from "./ReturnRulesFields"

type ReturnSettings = {
  maxDays: number
  description: string
  customerCanRequest: boolean
  autoApprove: boolean
  autoCompleteDelivered: boolean
  rules: ReturnRules
}

/** Settings → Returns: the channel's return window, policy text and request behaviour. */
export function ReturnSettingsPage() {
  const query = useQuery(rpc.admin.returns.settings.get.queryOptions())

  if (query.error) return <Alert variant="error">{toApiError(query.error).message}</Alert>
  if (!query.data) return <Skeleton className="h-48 w-full" />

  return (
    <Container className="flex flex-col gap-4">
      <Heading level="h2">{m.return_settings()}</Heading>
      {/* Keyed by the server copy: an update reload restarts the form from saved values. */}
      <ReturnSettingsForm key={JSON.stringify(query.data)} settings={query.data} />
    </Container>
  )
}

function ReturnSettingsForm({ settings }: { settings: ReturnSettings }) {
  const queryClient = useQueryClient()
  const { can } = usePermissions()
  const canSave = can("settings:write")
  const [days, setDays] = useState(String(settings.maxDays))
  const [description, setDescription] = useState(settings.description)
  const [customerCanRequest, setCustomerCanRequest] = useState(settings.customerCanRequest)
  const [autoApprove, setAutoApprove] = useState(settings.autoApprove)
  const [autoCompleteDelivered, setAutoCompleteDelivered] = useState(settings.autoCompleteDelivered)

  const [rules, setRules] = useState(() => toRuleValues(settings.rules))
  const parsedRules = fromRuleValues(rules)

  const maxDays = Number(days)
  const invalid = !Number.isInteger(maxDays) || maxDays < 1 || maxDays > 365
  const descriptionTooLong = description.length > 4000

  const save = useMutation({
    mutationFn: () =>
      rpc.admin.returns.settings.update({
        maxDays,
        description: description.trim(),
        customerCanRequest,
        autoApprove,
        autoCompleteDelivered,
        ...(parsedRules ? { rules: parsedRules } : {}),
      }),
    onSuccess: () => {
      toast.success(m.return_settings_saved())
      void queryClient.invalidateQueries({ queryKey: rpc.admin.returns.settings.get.key() })
    },
    onError: (error) => toast.error(toApiError(error).message),
  })

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (!invalid && !descriptionTooLong && parsedRules) save.mutate()
  }

  return (
    <form className="flex max-w-lg flex-col gap-3" onSubmit={submit} noValidate>
      <fieldset className="flex flex-col gap-3" disabled={!canSave}>
        <div className="flex flex-col gap-1">
          <Label htmlFor="return-window">{m.return_window_days()}</Label>
          <Input
            id="return-window"
            inputMode="numeric"
            value={days}
            aria-invalid={invalid ? true : undefined}
            aria-describedby={invalid ? "return-window-error" : undefined}
            onChange={(event) => setDays(event.target.value)}
          />
          {invalid ? (
            <Hint id="return-window-error" variant="error">
              {m.enter_a_whole_number_from_1_to_365()}
            </Hint>
          ) : null}
        </div>
        <div className="flex flex-col gap-1">
          <Label htmlFor="return-description">{m.description()}</Label>
          <Textarea
            id="return-description"
            maxLength={4000}
            value={description}
            aria-invalid={descriptionTooLong ? true : undefined}
            aria-describedby={descriptionTooLong ? "return-description-error" : undefined}
            onChange={(event) => setDescription(event.target.value)}
          />
          {descriptionTooLong ? (
            <Hint id="return-description-error" variant="error" role="alert">
              {m.description_must_be_at_most_4000_characters()}
            </Hint>
          ) : (
            <Text size="small" className="text-muted-foreground">
              {m.shown_to_customers_on_the_return_form()}
            </Text>
          )}
        </div>
        <div className="flex items-center gap-2">
          <Switch
            aria-label={m.allow_customer_requests()}
            checked={customerCanRequest}
            onCheckedChange={setCustomerCanRequest}
          />
          <Text size="small">{m.allow_customer_requests()}</Text>
        </div>
        <div className="flex items-center gap-2">
          <Switch
            aria-label={m.auto_approve_returns()}
            checked={autoApprove}
            onCheckedChange={setAutoApprove}
          />
          <Text size="small">{m.auto_approve_returns()}</Text>
        </div>
        <div className="flex items-center gap-2">
          <Switch
            aria-label={m.auto_complete_delivered_orders()}
            checked={autoCompleteDelivered}
            onCheckedChange={setAutoCompleteDelivered}
          />
          <Text size="small">{m.auto_complete_delivered_orders()}</Text>
        </div>
        <Text size="small" className="text-muted-foreground">
          {m.completes_delivered_orders_once_the_return_window_closes()}
        </Text>
        <ReturnRulesFields values={rules} onChange={setRules} />
      </fieldset>
      {canSave ? (
        <div className="flex justify-end">
          <Button
            type="submit"
            isLoading={save.isPending}
            disabled={invalid || descriptionTooLong || !parsedRules}
          >
            {m.save()}
          </Button>
        </div>
      ) : null}
    </form>
  )
}
