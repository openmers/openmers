import {
  Alert,
  Button,
  Hint,
  Input,
  Label,
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
  toast,
} from "@openmers/ui"
import { Trash2 } from "@openmers/ui/icons"
import { type QueryKey, useMutation, useQuery, useQueryClient } from "@tanstack/react-query"
import { useNavigate } from "@tanstack/react-router"
import { useState } from "react"
import { CurrencySelect } from "../../components/CurrencySelect"
import { LanguageLabel } from "../../components/LanguageLabel"
import { SettingsForm } from "../../components/SettingsForm"
import { SwitchRow } from "../../components/SettingsPage"
import { rpc } from "../../lib/api"
import { toApiError } from "../../lib/apiError"
import { LANGUAGE_CODES } from "../../lib/languageCodes"
import { languageName } from "../../lib/languages"
import { useActiveChannel } from "../../lib/useChannelCurrency"
import { m } from "../../paraglide/messages.js"
import { MissingTranslationsPanel } from "./MissingTranslationsPanel"
import {
  emptyMarket,
  MARKET_NAME_MAX_LENGTH,
  MARKET_POSITION_MAX,
  type MarketErrors,
  type MarketRow,
  type MarketValues,
  toMarketInput,
  toMarketValues,
  validateMarket,
} from "./marketForm"

/** Adds a market, or changes or deletes a saved one and lists what it still has to translate. */
export function MarketPage({ market, canWrite }: { market?: MarketRow; canWrite: boolean }) {
  const queryClient = useQueryClient()
  const navigate = useNavigate()
  const [start] = useState(() => (market ? toMarketValues(market) : emptyMarket))
  const [values, setValues] = useState(start)
  const channel = useActiveChannel()
  const languagesOf = useQuery({
    ...rpc.admin.channels.get.queryOptions({ input: { id: channel?.id ?? "" } }),
    enabled: Boolean(channel),
  }).data?.langs
  // A market keeps its language while the channel cannot be read.
  const languages = [...new Set([...(languagesOf ?? LANGUAGE_CODES), values.lang])].filter(Boolean)
  const [errors, setErrors] = useState<MarketErrors>({})

  const finish = (message: string, queryKey: QueryKey = rpc.admin.markets.key()) => {
    toast.success(message)
    void queryClient.invalidateQueries({ queryKey })
    void navigate({ to: "/settings/markets", ignoreBlocker: true })
  }
  const onError = (error: unknown) => setErrors({ form: toApiError(error).message })
  const save = useMutation({
    mutationFn: async () => {
      const input = toMarketInput(values)
      if (market) await rpc.admin.markets.update({ id: market.id, patch: input })
      else await rpc.admin.markets.create(input)
    },
    onSuccess: () => finish(market ? m.market_saved() : m.market_created()),
    onError,
  })
  const remove = useMutation({
    mutationFn: (id: string) => rpc.admin.markets.delete({ id }),
    // not its missing translations, which are gone with it
    onSuccess: () => finish(m.market_deleted(), rpc.admin.markets.list.key()),
    onError,
  })

  function submit() {
    const found = validateMarket(values)
    setErrors(found)
    if (Object.keys(found).length === 0) save.mutate()
  }
  function update<K extends keyof MarketValues>(key: K, value: MarketValues[K]) {
    setValues((current) => ({ ...current, [key]: value }))
  }

  return (
    <SettingsForm
      title={market ? m.edit_market() : m.new_market()}
      closeTo="/settings/markets"
      canSave={canWrite}
      dirty={JSON.stringify(values) !== JSON.stringify(start)}
      isPending={save.isPending || remove.isPending}
      onSave={submit}
      extra={
        market ? (
          <Button type="button" variant="danger" onClick={() => remove.mutate(market.id)}>
            <Trash2 aria-hidden />
            {m.delete()}
          </Button>
        ) : null
      }
    >
      {errors.form ? <Alert variant="error">{errors.form}</Alert> : null}
      <div className="flex flex-col gap-1">
        <Label htmlFor="market-name">{m.name()}</Label>
        <Input
          id="market-name"
          maxLength={MARKET_NAME_MAX_LENGTH}
          value={values.name}
          aria-invalid={errors.name ? true : undefined}
          aria-describedby={errors.name ? "market-name-error" : undefined}
          onChange={(e) => update("name", e.target.value)}
        />
        {errors.name ? (
          <Hint id="market-name-error" variant="error" role="alert">
            {errors.name}
          </Hint>
        ) : null}
      </div>
      <div className="grid grid-cols-2 gap-3">
        <div className="flex flex-col gap-1">
          <Label htmlFor="market-currency">{m.currency()}</Label>
          <CurrencySelect
            id="market-currency"
            value={values.currency}
            only={channel?.currencies}
            aria-invalid={errors.currency ? true : undefined}
            aria-describedby={errors.currency ? "market-currency-error" : undefined}
            onChange={(currency) => update("currency", currency)}
          />
          {errors.currency ? (
            <Hint id="market-currency-error" variant="error" role="alert">
              {errors.currency}
            </Hint>
          ) : (
            <Hint>{m.market_currency_hint()}</Hint>
          )}
        </div>
        <div className="flex flex-col gap-1">
          <Label htmlFor="market-lang">{m.language()}</Label>
          <Select value={values.lang} onValueChange={(lang) => update("lang", lang)}>
            <SelectTrigger
              id="market-lang"
              aria-invalid={errors.lang ? true : undefined}
              aria-describedby={errors.lang ? "market-lang-error" : undefined}
            >
              <SelectValue placeholder={m.language()} />
            </SelectTrigger>
            <SelectContent>
              {languages.map((code) => (
                <SelectItem key={code} value={code} textValue={languageName(code)}>
                  <LanguageLabel code={code} />
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
          {errors.lang ? (
            <Hint id="market-lang-error" variant="error" role="alert">
              {errors.lang}
            </Hint>
          ) : null}
        </div>
      </div>
      <div className="flex flex-col gap-1">
        <Label htmlFor="market-position">{m.position()}</Label>
        <Input
          id="market-position"
          type="number"
          min={0}
          max={MARKET_POSITION_MAX}
          value={values.position}
          aria-invalid={errors.position ? true : undefined}
          aria-describedby={errors.position ? "market-position-error" : undefined}
          onChange={(e) => update("position", e.target.value)}
        />
        {errors.position ? (
          <Hint id="market-position-error" variant="error" role="alert">
            {errors.position}
          </Hint>
        ) : null}
      </div>

      <SwitchRow
        label={m.enabled()}
        checked={values.enabled}
        onChange={(checked) => update("enabled", checked)}
      />
      {market ? <MissingTranslationsPanel market={market} /> : null}
    </SettingsForm>
  )
}
