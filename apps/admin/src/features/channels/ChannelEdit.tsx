import {
  Alert,
  Badge,
  Button,
  Container,
  Hint,
  Input,
  Label,
  Skeleton,
  Switch,
  toast,
} from "@openmers/ui"
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query"
import { type FormEvent, useState } from "react"
import { CurrencyListField } from "../../components/CurrencyListField"
import { CurrencySelect } from "../../components/CurrencySelect"
import { SettingsPage } from "../../components/SettingsPage"
import { rpc } from "../../lib/api"
import { apiErrorCode, toApiError } from "../../lib/apiError"
import { usePermissions } from "../../lib/permissions"
import { m } from "../../paraglide/messages.js"
import { usePageTitle } from "../shell/usePageTitle"
import { ChannelDomains } from "./ChannelDomains"
import { ChannelLanguages } from "./ChannelLanguages"
import { ChannelTypeField } from "./ChannelTypeField"
import {
  type ChannelDetail,
  type FieldErrors,
  toUpdateInput,
  toValues,
  type UpdateInput,
  validate,
} from "./channelForm"

type TextField = "statementName" | "timezone"

const fields: { name: TextField; label: string; hint?: string }[] = [
  {
    name: "statementName",
    label: m.store_name(),
    hint: m.shown_on_the_storefront_and_in_e_mails(),
  },
  { name: "timezone", label: m.timezone() },
]

// The API answers a refused currency change as CONFLICT, like a stale form.
const CURRENCY_IN_USE = m.the_default_currency_cannot_change_once_the_store()

export function ChannelEdit({ id }: { id: string }) {
  const query = useQuery(rpc.admin.channels.get.queryOptions({ input: { id } }))
  usePageTitle(query.data ? (query.data.statementName ?? query.data.code) : null)
  if (query.error) return <Alert variant="error">{toApiError(query.error).message}</Alert>
  if (!query.data) return <Skeleton className="h-48 w-full" />
  return (
    <SettingsPage
      title={query.data.statementName ?? query.data.code}
      action={query.data.isDefault ? <Badge>{m.default()}</Badge> : null}
    >
      {/* Keyed by version: a save or a conflict reload starts the form from the server copy. */}
      <SettingsForm key={query.data.version} channel={query.data} />
      <ChannelLanguages channel={query.data} />
      <ChannelDomains channel={query.data} />
    </SettingsPage>
  )
}

function SettingsForm({ channel }: { channel: ChannelDetail }) {
  const queryClient = useQueryClient()
  const { can } = usePermissions()
  const canSave = can("channels:write")
  const [values, setValues] = useState(() => toValues(channel))
  const [errors, setErrors] = useState<FieldErrors>({})
  const refresh = () => queryClient.invalidateQueries({ queryKey: rpc.admin.channels.key() })

  const save = useMutation({
    mutationFn: (input: UpdateInput) => rpc.admin.channels.update(input),
    onSuccess: () => {
      toast.success(m.channel_saved())
      void refresh()
    },
    onError: (error, input) => {
      const currencyChanged =
        input.defaultCurrency !== channel.defaultCurrency ||
        channel.currencies.some((currency) => !input.currencies?.includes(currency))
      const refused = apiErrorCode(error) === "CONFLICT" && currencyChanged
      setErrors({ form: refused ? CURRENCY_IN_USE : toApiError(error).message })
      // A newer copy exists: reload it so the next save carries the current version.
      if (apiErrorCode(error) === "CONFLICT") void refresh()
    },
  })

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const input = toUpdateInput(channel, values)
    const found = validate(input)
    setErrors(found)
    if (Object.keys(found).length === 0) save.mutate(input)
  }

  return (
    <Container>
      <form className="flex flex-col gap-3" onSubmit={submit} noValidate>
        {errors.form ? <Alert variant="error">{errors.form}</Alert> : null}
        <fieldset className="flex flex-col gap-3" disabled={!canSave}>
          {fields.map((field) => {
            const error = errors[field.name]
            const described = error ? `${field.name}-error` : undefined
            return (
              <div key={field.name} className="flex flex-col gap-1">
                <Label htmlFor={field.name}>{field.label}</Label>
                <Input
                  id={field.name}
                  value={values[field.name]}
                  aria-invalid={error ? true : undefined}
                  aria-describedby={described}
                  onChange={(event) => setValues({ ...values, [field.name]: event.target.value })}
                />
                {error ? (
                  <Hint id={described} variant="error">
                    {error}
                  </Hint>
                ) : field.hint ? (
                  <Hint>{field.hint}</Hint>
                ) : null}
              </div>
            )
          })}
          <ChannelTypeField
            value={values.type}
            onChange={(type) => setValues({ ...values, type })}
          />
          <div className="flex flex-col gap-1">
            <Label htmlFor="defaultCurrency">{m.default_currency()}</Label>
            <CurrencySelect
              id="defaultCurrency"
              value={values.defaultCurrency}
              only={values.currencies}
              aria-invalid={errors.defaultCurrency ? true : undefined}
              onChange={(defaultCurrency) => setValues({ ...values, defaultCurrency })}
            />
            {errors.defaultCurrency ? <Hint variant="error">{errors.defaultCurrency}</Hint> : null}
          </div>
          <CurrencyListField
            id="currencies"
            label={m.currencies()}
            error={errors.currencies}
            value={values.currencies}
            fixed={values.defaultCurrency}
            onChange={(currencies) => setValues({ ...values, currencies })}
          />
          <div className="flex items-center gap-2">
            <Switch
              id="syncPrices"
              checked={values.syncPrices}
              aria-label={m.sync_prices()}
              onCheckedChange={(checked) => setValues({ ...values, syncPrices: checked })}
            />
            <div className="flex flex-col">
              <Label htmlFor="syncPrices">{m.sync_prices()}</Label>
              <Hint>{m.copy_price_list_changes_to_other_channels_in()}</Hint>
            </div>
          </div>
        </fieldset>
        {canSave ? (
          <div className="flex justify-end">
            <Button type="submit" isLoading={save.isPending}>
              {m.save()}
            </Button>
          </div>
        ) : null}
      </form>
    </Container>
  )
}
