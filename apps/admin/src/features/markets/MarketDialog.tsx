import {
  Alert,
  Button,
  FocusModal,
  FocusModalBody,
  FocusModalClose,
  FocusModalContent,
  FocusModalFooter,
  FocusModalHeader,
  FocusModalTitle,
  Hint,
  Input,
  Label,
  Switch,
  toast,
} from "@openmers/ui"
import { useMutation, useQueryClient } from "@tanstack/react-query"
import { type FormEvent, useEffect, useState } from "react"
import { rpc } from "../../lib/api"
import { toApiError } from "../../lib/apiError"
import { m } from "../../paraglide/messages.js"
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

export function MarketDialog({
  open,
  market,
  onOpenChange,
}: {
  open: boolean
  market: MarketRow | null
  onOpenChange: (open: boolean) => void
}) {
  const queryClient = useQueryClient()
  const [values, setValues] = useState<MarketValues>(emptyMarket)
  const [errors, setErrors] = useState<MarketErrors>({})
  useEffect(() => {
    if (!open) return
    setValues(market ? toMarketValues(market) : emptyMarket)
    setErrors({})
  }, [open, market])

  const save = useMutation({
    mutationFn: async () => {
      const input = toMarketInput(values)
      if (market) return rpc.admin.markets.update({ id: market.id, patch: input })
      return rpc.admin.markets.create(input)
    },
    onSuccess: () => {
      toast.success(market ? m.market_saved() : m.market_created())
      void queryClient.invalidateQueries({ queryKey: rpc.admin.markets.key() })
      onOpenChange(false)
    },
    onError: (error) => setErrors({ form: toApiError(error).message }),
  })

  function submit(event: FormEvent) {
    event.preventDefault()
    const found = validateMarket(values)
    setErrors(found)
    if (Object.keys(found).length === 0) save.mutate()
  }
  function update<K extends keyof MarketValues>(key: K, value: MarketValues[K]) {
    setValues((current) => ({ ...current, [key]: value }))
  }

  return (
    <FocusModal open={open} onOpenChange={onOpenChange}>
      <FocusModalContent>
        <form onSubmit={submit}>
          <FocusModalHeader>
            <FocusModalTitle>{market ? m.edit_market() : m.new_market()}</FocusModalTitle>
          </FocusModalHeader>
          <FocusModalBody className="flex flex-col gap-3">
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
            <div className="flex items-center gap-2">
              <Switch
                id="market-enabled"
                checked={values.enabled}
                onCheckedChange={(checked) => update("enabled", checked)}
              />
              <Label htmlFor="market-enabled">{m.enabled()}</Label>
            </div>
          </FocusModalBody>
          <FocusModalFooter>
            <FocusModalClose asChild>
              <Button type="button" variant="secondary" disabled={save.isPending}>
                {m.cancel()}
              </Button>
            </FocusModalClose>
            <Button type="submit" isLoading={save.isPending}>
              {m.save()}
            </Button>
          </FocusModalFooter>
        </form>
      </FocusModalContent>
    </FocusModal>
  )
}
