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
import { useMutation, useQueryClient } from "@tanstack/react-query"
import { useNavigate } from "@tanstack/react-router"
import { useState } from "react"
import { SettingsForm } from "../../components/SettingsForm"
import { rpc } from "../../lib/api"
import { toApiError } from "../../lib/apiError"
import { usePermissions } from "../../lib/permissions"
import { m } from "../../paraglide/messages.js"
import { NotFound } from "../shell/NotFound"
import { PriceListGroups } from "./PriceListGroups"
import {
  buildCreate,
  emptyPriceList,
  type FieldErrors,
  type PriceListType,
  type PriceListValues,
  priceListTypes,
} from "./priceForm"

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
  const create = useMutation({
    mutationFn: (input: ReturnType<typeof buildCreate>["input"]) =>
      rpc.admin.priceLists.create(input),
    onSuccess: () => {
      toast.success(m.price_list_created())
      void queryClient.invalidateQueries({ queryKey: rpc.admin.priceLists.key() })
      void navigate({ to: "/settings/prices", ignoreBlocker: true })
    },
    onError: (failure) => setErrors({ form: toApiError(failure).message }),
  })

  const set = <K extends keyof PriceListValues>(name: K, value: PriceListValues[K]) =>
    setValues((current) => ({ ...current, [name]: value }))

  function submit() {
    const built = buildCreate(values)
    setErrors(built.errors)
    if (Object.keys(built.errors).length > 0) return
    create.mutate(built.input)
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
        <Input
          id="price-list-currency"
          value={values.currency}
          placeholder="USD"
          maxLength={3}
          aria-invalid={errors.currency ? true : undefined}
          aria-describedby={errors.currency ? "currency-error" : undefined}
          onChange={(event) => set("currency", event.target.value.toUpperCase())}
        />
        {errors.currency ? (
          <FieldError name="currency" errors={errors} />
        ) : (
          <Hint>{m.three_letter_code_cannot_be_changed_later()}</Hint>
        )}
      </div>
      <div className="flex flex-col gap-1">
        <Label id="price-list-type-label">{m.type()}</Label>
        <Select value={values.type} onValueChange={(value) => set("type", value as PriceListType)}>
          <SelectTrigger aria-labelledby="price-list-type-label">
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            {priceListTypes.map((type) => (
              <SelectItem key={type} value={type}>
                {typeLabels[type]}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
        <Hint>{m.cannot_be_changed_later()}</Hint>
      </div>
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
      <div className="flex items-center gap-2">
        <Checkbox
          id="price-list-includes-tax"
          checked={values.includesTax}
          onCheckedChange={(checked) => set("includesTax", checked)}
        />
        <Label htmlFor="price-list-includes-tax">{m.prices_include_tax()}</Label>
      </div>
      {values.type === "contract" ? (
        <PriceListGroups
          value={values.customerGroupIds}
          onChange={(ids) => set("customerGroupIds", ids)}
        />
      ) : null}
    </SettingsForm>
  )
}
