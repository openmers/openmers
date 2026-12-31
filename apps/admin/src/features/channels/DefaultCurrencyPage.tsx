import {
  Alert,
  Button,
  Container,
  Hint,
  Input,
  Label,
  prompt,
  SkeletonCard,
  toast,
} from "@openmers/ui"
import { keepPreviousData, useMutation, useQuery, useQueryClient } from "@tanstack/react-query"
import { useNavigate } from "@tanstack/react-router"
import { useState } from "react"
import { CurrencySelect } from "../../components/CurrencySelect"
import { SettingsPage, SwitchRow } from "../../components/SettingsPage"
import { rpc } from "../../lib/api"
import { toApiError } from "../../lib/apiError"
import { usePermissions } from "../../lib/permissions"
import { useDebouncedValue } from "../../lib/useDebouncedValue"
import { m } from "../../paraglide/messages.js"
import { getLocale } from "../../paraglide/runtime.js"
import { decimal } from "../prices/priceRule"
import { usePageTitle } from "../shell/usePageTitle"
import { CurrencyAmounts } from "./CurrencyAmounts"
import { CurrencyPrices } from "./CurrencyPrices"
import type { ChannelDetail } from "./channelForm"

const LIST = "/settings/channels/$channelId"
const rateDay = new Intl.DateTimeFormat(getLocale(), { dateStyle: "long", timeZone: "UTC" })

export function DefaultCurrencyPage({ id }: { id: string }) {
  const query = useQuery(rpc.admin.channels.get.queryOptions({ input: { id } }))
  usePageTitle(
    m.change_default_currency(),
    query.data && {
      label: query.data.statementName ?? query.data.code,
      to: `/settings/channels/${id}`,
    },
  )
  if (query.error) return <Alert variant="error">{toApiError(query.error).message}</Alert>
  if (!query.data) return <SkeletonCard className="h-48" />
  return (
    <SettingsPage title={m.change_default_currency()} hint={m.change_default_currency_hint()}>
      <ChangeCurrency channel={query.data} />
    </SettingsPage>
  )
}

/** The new currency and rate, what they change, and the button that does it. */
function ChangeCurrency({ channel }: { channel: ChannelDetail }) {
  const queryClient = useQueryClient()
  const navigate = useNavigate()
  const canWrite = usePermissions().can("channels:write")
  const [currency, setCurrency] = useState(
    () => channel.currencies.find((code) => code !== channel.defaultCurrency) ?? "",
  )
  // `null`: untouched, so the daily rate counts
  const [rate, setRate] = useState<string | null>(null)
  const [fillPrices, setFillPrices] = useState(true)
  const [removeOld, setRemoveOld] = useState(false)
  const typed = decimal(useDebouncedValue(rate ?? "", 300))
  const input = { id: channel.id, currency, rate: typed > 0 ? typed : undefined }
  const preview = useQuery({
    ...rpc.admin.channels.previewCurrency.queryOptions({ input }),
    enabled: currency !== "",
    placeholderData: keepPreviousData,
  })
  const plan = preview.data?.to === currency ? preview.data : undefined

  const change = useMutation({
    mutationFn: rpc.admin.channels.changeCurrency,
    onSuccess: () => {
      toast.success(m.default_currency_changed({ currency }))
      void navigate({ to: LIST, params: { channelId: channel.id } })
    },
    onError: (error) => toast.error(toApiError(error).message),
    // prices, fees and discounts on every screen are read anew
    onSettled: () => queryClient.invalidateQueries(),
  })

  if (!canWrite) return null
  const shared = plan?.items.filter((item) => item.shared).map((item) => item.name) ?? []
  const held = plan ? plan.removal.giftCards + plan.removal.storeCredits > 0 : false
  const fills = Boolean(plan && plan.missing.count > 0 && fillPrices)
  const noRate = plan?.rate === null && (fills || plan.items.some((item) => item.after === null))
  // the amounts on the page are of an earlier rate while a new one is typed
  const settled =
    (rate === null || (typed > 0 && decimal(rate) === typed)) && !preview.isPlaceholderData

  async function submit() {
    if (!plan) return
    const confirmed = await prompt({
      title: m.change_default_currency(),
      description: m.change_currency_confirm({ currency: plan.to }),
      confirmText: m.change_currency_to({ currency: plan.to }),
    })
    if (!confirmed) return
    change.mutate({
      id: channel.id,
      version: plan.version,
      currency: plan.to,
      rate: plan.rate ?? undefined,
      fillPrices: fills,
      removeOld: removeOld && !held,
    })
  }

  return (
    <>
      <Container className="flex flex-col gap-3">
        <div className="flex flex-col gap-1">
          <Label htmlFor="new-currency">{m.new_default_currency()}</Label>
          <CurrencySelect
            id="new-currency"
            value={currency}
            without={[channel.defaultCurrency]}
            onChange={(code) => {
              setCurrency(code)
              setRate(null)
            }}
          />
        </div>
        {plan?.needsRate ? (
          <div className="flex flex-col gap-1">
            <Label htmlFor="currency-rate">
              {m.n1_in({ currency: plan.from, currency2: plan.to })}
            </Label>
            <Input
              id="currency-rate"
              inputMode="decimal"
              value={rate ?? (plan.rate === null ? "" : String(plan.rate))}
              onChange={(event) => setRate(event.target.value)}
            />
            <Hint>
              {plan.rateDay
                ? m.daily_rate_of({ day: rateDay.format(Date.parse(plan.rateDay)) })
                : m.type_the_exchange_rate()}
            </Hint>
          </div>
        ) : null}
      </Container>
      {preview.error ? <Alert variant="error">{toApiError(preview.error).message}</Alert> : null}
      {currency && !plan && !preview.error ? <SkeletonCard className="h-48" /> : null}
      {plan ? (
        <>
          <CurrencyPrices plan={plan} fill={fillPrices} onFill={setFillPrices} />
          <CurrencyAmounts plan={plan} />
          <Container>
            <SwitchRow
              label={m.stop_selling_in({ currency: plan.from })}
              hint={
                held
                  ? m.currency_held_by_customers({ currency: plan.from })
                  : plan.removal.markets.length > 0
                    ? `${m.stop_selling_in_hint({ currency: plan.from })} ${m.markets_turned_off({ names: plan.removal.markets.join(", ") })}`
                    : m.stop_selling_in_hint({ currency: plan.from })
              }
              checked={removeOld && !held}
              disabled={held}
              onChange={setRemoveOld}
            />
          </Container>
          {shared.length > 0 ? (
            <Alert variant="error">{m.currency_change_shared({ names: shared.join(", ") })}</Alert>
          ) : null}
          <div className="flex justify-end">
            <Button
              type="button"
              disabled={shared.length > 0 || noRate || !settled}
              isLoading={change.isPending}
              onClick={() => void submit()}
            >
              {m.change_currency_to({ currency: plan.to })}
            </Button>
          </div>
        </>
      ) : null}
    </>
  )
}
