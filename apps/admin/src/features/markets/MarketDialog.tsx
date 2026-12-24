import { Alert, Button, Hint, Input, Label, toast } from "@openmers/ui"
import { type QueryKey, useMutation, useQueryClient } from "@tanstack/react-query"
import { useNavigate } from "@tanstack/react-router"
import { useState } from "react"
import { SettingsDialog } from "../../components/SettingsDialog"
import { SwitchRow } from "../../components/SettingsPage"
import { rpc } from "../../lib/api"
import { toApiError } from "../../lib/apiError"
import { m } from "../../paraglide/messages.js"
import { MissingTranslationsPanel } from "./MissingTranslationsPanel"
import {
  emptyMarket,
  MARKET_LANG_MAX_LENGTH,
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
export function MarketDialog({ market, canWrite }: { market?: MarketRow; canWrite: boolean }) {
  const queryClient = useQueryClient()
  const navigate = useNavigate()
  const [start] = useState(() => (market ? toMarketValues(market) : emptyMarket))
  const [values, setValues] = useState(start)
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
    <SettingsDialog
      title={market ? m.edit_market() : m.new_market()}
      closeTo="/settings/markets"
      canSave={canWrite}
      dirty={JSON.stringify(values) !== JSON.stringify(start)}
      isPending={save.isPending || remove.isPending}
      onSave={submit}
      extra={
        market ? (
          <Button type="button" variant="danger" onClick={() => remove.mutate(market.id)}>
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
          <Input
            id="market-currency"
            placeholder="EUR"
            value={values.currency}
            aria-invalid={errors.currency ? true : undefined}
            aria-describedby={errors.currency ? "market-currency-error" : undefined}
            onChange={(e) => update("currency", e.target.value.toUpperCase())}
          />
          {errors.currency ? (
            <Hint id="market-currency-error" variant="error" role="alert">
              {errors.currency}
            </Hint>
          ) : null}
        </div>
        <div className="flex flex-col gap-1">
          <Label htmlFor="market-lang">{m.language()}</Label>
          <Input
            id="market-lang"
            placeholder="de"
            maxLength={MARKET_LANG_MAX_LENGTH}
            value={values.lang}
            aria-invalid={errors.lang ? true : undefined}
            aria-describedby={errors.lang ? "market-lang-error" : undefined}
            onChange={(e) => update("lang", e.target.value)}
          />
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
    </SettingsDialog>
  )
}
