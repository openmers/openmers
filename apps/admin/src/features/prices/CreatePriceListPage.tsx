import {
  Alert,
  Checkbox,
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
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query"
import { useNavigate } from "@tanstack/react-router"
import { useState } from "react"
import { CurrencySelect } from "../../components/CurrencySelect"
import { SettingsForm } from "../../components/SettingsForm"
import { rpc } from "../../lib/api"
import { toApiError } from "../../lib/apiError"
import { usePermissions } from "../../lib/permissions"
import { useActiveChannel } from "../../lib/useChannelCurrency"
import { m } from "../../paraglide/messages.js"
import { NotFound } from "../shell/NotFound"
import { PriceListGroups } from "./PriceListGroups"
import { PriceRuleFields } from "./PriceRuleFields"
import {
  buildCreate,
  type CreatePriceListInput,
  emptyPriceList,
  type FieldErrors,
  type PriceListType,
  type PriceListValues,
  priceListTypes,
} from "./priceForm"
import { type Rule, type RuleValues, readRule, toRuleValues } from "./priceRule"
import { useDailyRate } from "./useDailyRate"

const typeLabels: Record<PriceListType, string> = {
  base: m.base(),
  sale: m.sale(),
  contract: m.contract(),
}

function FieldError({ name, errors }: { name: keyof PriceListValues; errors: FieldErrors }) {
  const error = errors[name]
  if (!error) return null
  return (
    <Hint id={`${name}-error`} role="alert" variant="error">
      {error}
    </Hint>
  )
}

/** Create a price list; `currency` and `type` cannot be changed after creation. */
export function CreatePriceListPage() {
  const canWrite = usePermissions().can("prices:write")
  const navigate = useNavigate()
  const queryClient = useQueryClient()
  const [values, setValues] = useState<PriceListValues>(emptyPriceList)
  const [errors, setErrors] = useState<FieldErrors>({})
  const lists = useQuery(rpc.admin.priceLists.list.queryOptions({ input: {} })).data ?? []
  const main = lists.find((list) => list.isDefault)
  // null = not touched: the new list starts from the shop's own prices
  const [ruleChoice, setRule] = useState<RuleValues | null>(null)
  const rule = ruleChoice ?? toRuleValues(null, main?.publicId)
  const sources = lists.filter((list) => !list.follow)
  const source = sources.find((list) => list.publicId === rule.source)
  const daily = useDailyRate(source?.currency, values.currency)
  const channel = useActiveChannel()
  // One list of base prices per currency; further ones are sales or contracts.
  const hasBase = lists.some((list) => list.type === "base" && list.currency === values.currency)
  const type = hasBase && values.type === "base" ? "sale" : values.type
  const create = useMutation({
    mutationFn: async ({ input, follow }: { input: CreatePriceListInput; follow: Rule | null }) => {
      const { publicId } = await rpc.admin.priceLists.create(input)
      const failed = follow
        ? await rpc.admin.priceLists.follow({ publicId, follow }).then(
            () => null,
            (error: unknown) => toApiError(error).message,
          )
        : null
      return { publicId, failed }
    },
    onSuccess: ({ publicId, failed }) => {
      if (failed) toast.error(m.list_created_rule_failed({ message: failed }))
      else toast.success(m.price_list_created())
      void queryClient.invalidateQueries({ queryKey: rpc.admin.priceLists.key() })
      void navigate({
        to: "/settings/prices/$priceListId",
        params: { priceListId: publicId },
        ignoreBlocker: true,
      })
    },
    onError: (failure) => setErrors({ form: toApiError(failure).message }),
  })

  const set = <K extends keyof PriceListValues>(name: K, value: PriceListValues[K]) =>
    setValues((current) => ({ ...current, [name]: value }))

  function submit() {
    // Both lists have to treat tax the same way.
    const includesTax = source && values.currency ? source.includesTax : values.includesTax
    const built = buildCreate({ ...values, type, includesTax })
    const follow = source ? readRule(rule, source, values.currency, daily.rate) : null
    setErrors(built.errors)
    if (Object.keys(built.errors).length > 0 || follow?.problem) return
    create.mutate({ input: built.input, follow: follow?.rule ?? null })
  }

  if (!canWrite) return <NotFound />
  return (
    <SettingsForm
      title={m.create_price_list()}
      closeTo="/settings/prices"
      canSave
      dirty={JSON.stringify(values) !== JSON.stringify(emptyPriceList)}
      saveDisabled={false}
      saveLabel={m.create_price_list()}
      noValidate
      isPending={create.isPending}
      onSave={submit}
    >
      {errors.form ? <Alert variant="error">{errors.form}</Alert> : null}
      <div className="flex flex-col gap-1">
        <Label htmlFor="price-list-name">{m.name()}</Label>
        <Input
          id="price-list-name"
          value={values.name}
          aria-invalid={errors.name ? true : undefined}
          aria-describedby={errors.name ? "name-error" : undefined}
          onChange={(event) => set("name", event.target.value)}
        />
        <FieldError name="name" errors={errors} />
      </div>
      <div className="flex flex-col gap-1">
        <Label htmlFor="price-list-currency">{m.currency()}</Label>
        <CurrencySelect
          id="price-list-currency"
          value={values.currency}
          aria-invalid={errors.currency ? true : undefined}
          aria-describedby={errors.currency ? "currency-error" : undefined}
          onChange={(currency) => set("currency", currency)}
        />
        {errors.currency ? (
          <FieldError name="currency" errors={errors} />
        ) : (
          <Hint>
            {values.currency && channel && !channel.currencies.includes(values.currency)
              ? m.currency_not_sold_yet()
              : m.new_list_currency_hint()}
          </Hint>
        )}
      </div>
      <div className="flex flex-col gap-1">
        <Label id="price-list-type-label">{m.type()}</Label>
        <Select value={type} onValueChange={(value) => set("type", value as PriceListType)}>
          <SelectTrigger aria-labelledby="price-list-type-label">
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            {priceListTypes.map((option) => (
              <SelectItem key={option} value={option} disabled={hasBase && option === "base"}>
                {typeLabels[option]}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
        <Hint>{hasBase ? m.a_list_with_this_currency_exists() : m.cannot_be_changed_later()}</Hint>
      </div>
      {values.currency && sources.length > 0 ? (
        <PriceRuleFields
          value={rule}
          sources={sources}
          currency={values.currency}
          daily={daily}
          onChange={setRule}
        />
      ) : null}
      <div className="flex flex-col gap-1">
        <Label htmlFor="price-list-priority">{m.priority()}</Label>
        <Input
          id="price-list-priority"
          inputMode="numeric"
          value={values.priority}
          aria-invalid={errors.priority ? true : undefined}
          aria-describedby={errors.priority ? "priority-error" : undefined}
          onChange={(event) => set("priority", event.target.value)}
        />
        <FieldError name="priority" errors={errors} />
      </div>
      <div className="flex flex-col gap-1">
        <Label htmlFor="price-list-starts-at">{m.starts_at()}</Label>
        <Input
          id="price-list-starts-at"
          type="datetime-local"
          value={values.startsAt}
          aria-invalid={errors.startsAt ? true : undefined}
          aria-describedby={errors.startsAt ? "startsAt-error" : undefined}
          onChange={(event) => set("startsAt", event.target.value)}
        />
        <FieldError name="startsAt" errors={errors} />
      </div>
      <div className="flex flex-col gap-1">
        <Label htmlFor="price-list-ends-at">{m.ends_at()}</Label>
        <Input
          id="price-list-ends-at"
          type="datetime-local"
          value={values.endsAt}
          aria-invalid={errors.endsAt ? true : undefined}
          aria-describedby={errors.endsAt ? "endsAt-error" : undefined}
          onChange={(event) => set("endsAt", event.target.value)}
        />
        <FieldError name="endsAt" errors={errors} />
      </div>
      {source && values.currency ? null : (
        <div className="flex items-center gap-2">
          <Checkbox
            id="price-list-includes-tax"
            checked={values.includesTax}
            onCheckedChange={(checked) => set("includesTax", checked)}
          />
          <Label htmlFor="price-list-includes-tax">{m.prices_include_tax()}</Label>
        </div>
      )}
      {type === "contract" ? (
        <PriceListGroups
          value={values.customerGroupIds}
          onChange={(ids) => set("customerGroupIds", ids)}
        />
      ) : null}
    </SettingsForm>
  )
}
