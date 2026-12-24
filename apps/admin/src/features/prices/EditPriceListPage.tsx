import { Alert, Checkbox, Hint, Input, Label, Skeleton, toast } from "@openmers/ui"
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query"
import { useNavigate } from "@tanstack/react-router"
import { useState } from "react"
import { SettingsForm } from "../../components/SettingsForm"
import { rpc } from "../../lib/api"
import { toApiError } from "../../lib/apiError"
import { currencyLabel } from "../../lib/currencies"
import { usePermissions } from "../../lib/permissions"
import { m } from "../../paraglide/messages.js"
import { NotFound } from "../shell/NotFound"
import { PriceListGroups } from "./PriceListGroups"
import {
  buildUpdate,
  type FieldErrors,
  type PriceList,
  type PriceListValues,
  toValues,
} from "./priceForm"

/** Settings of one list; currency and type stay as they were created. */
export function EditPriceListPage({ priceListId }: { priceListId: string }) {
  const canWrite = usePermissions().can("prices:write")
  const query = useQuery(rpc.admin.priceLists.list.queryOptions({ input: {} }))
  if (query.error) return <Alert variant="error">{toApiError(query.error).message}</Alert>
  if (!query.data) return <Skeleton className="h-96 w-full" />
  const list = query.data.find(({ publicId }) => publicId === priceListId)
  if (!list || !canWrite) return <NotFound />
  return <EditForm key={priceListId} list={list} />
}

function EditForm({ list }: { list: PriceList }) {
  const navigate = useNavigate()
  const closeTo = `/settings/prices/${list.publicId}`
  const queryClient = useQueryClient()
  const [start] = useState(() => toValues(list))
  const [values, setValues] = useState<PriceListValues>(start)
  const [errors, setErrors] = useState<FieldErrors>({})
  const save = useMutation({
    mutationFn: (input: ReturnType<typeof buildUpdate>["input"]) =>
      rpc.admin.priceLists.update(input),
    onSuccess: () => {
      toast.success(m.price_list_saved())
      void queryClient.invalidateQueries({ queryKey: rpc.admin.priceLists.key() })
      void navigate({ to: closeTo, ignoreBlocker: true })
    },
    onError: (failure) => setErrors({ form: toApiError(failure).message }),
  })

  const set = <K extends keyof PriceListValues>(name: K, value: PriceListValues[K]) =>
    setValues((current) => ({ ...current, [name]: value }))

  function submit() {
    const built = buildUpdate(list, values)
    setErrors(built.errors)
    if (Object.keys(built.errors).length > 0) return
    save.mutate(built.input)
  }

  return (
    <SettingsForm
      title={m.edit_price_list()}
      closeTo={closeTo}
      parent={list.name}
      canSave
      dirty={JSON.stringify(values) !== JSON.stringify(start)}
      noValidate
      isPending={save.isPending}
      onSave={submit}
    >
      {errors.form ? <Alert variant="error">{errors.form}</Alert> : null}
      <div className="flex flex-col gap-1">
        <Label htmlFor="edit-price-list-name">{m.name()}</Label>
        <Input
          id="edit-price-list-name"
          value={values.name}
          maxLength={200}
          aria-invalid={errors.name ? true : undefined}
          aria-describedby={errors.name ? "name-error" : undefined}
          onChange={(event) => set("name", event.target.value)}
        />
        {errors.name ? (
          <Hint id="name-error" variant="error" role="alert">
            {errors.name}
          </Hint>
        ) : null}
      </div>
      <div className="flex flex-col gap-1">
        <Label htmlFor="edit-price-list-currency">{m.currency()}</Label>
        <Input
          id="edit-price-list-currency"
          value={currencyLabel(values.currency)}
          disabled
          readOnly
        />
        <Hint>{m.currency_cannot_be_changed_after_creation()}</Hint>
      </div>
      <div className="flex flex-col gap-1">
        <Label htmlFor="edit-price-list-priority">{m.priority()}</Label>
        <Input
          id="edit-price-list-priority"
          inputMode="numeric"
          value={values.priority}
          aria-invalid={errors.priority ? true : undefined}
          aria-describedby={errors.priority ? "priority-error" : undefined}
          onChange={(event) => set("priority", event.target.value)}
        />
        {errors.priority ? (
          <Hint id="priority-error" variant="error" role="alert">
            {errors.priority}
          </Hint>
        ) : null}
      </div>
      <div className="flex flex-col gap-1">
        <Label htmlFor="edit-price-list-starts-at">{m.starts_at()}</Label>
        <Input
          id="edit-price-list-starts-at"
          type="datetime-local"
          value={values.startsAt}
          aria-invalid={errors.startsAt ? true : undefined}
          aria-describedby={errors.startsAt ? "startsAt-error" : undefined}
          onChange={(event) => set("startsAt", event.target.value)}
        />
        {errors.startsAt ? (
          <Hint id="startsAt-error" variant="error" role="alert">
            {errors.startsAt}
          </Hint>
        ) : null}
      </div>
      <div className="flex flex-col gap-1">
        <Label htmlFor="edit-price-list-ends-at">{m.ends_at()}</Label>
        <Input
          id="edit-price-list-ends-at"
          type="datetime-local"
          value={values.endsAt}
          aria-invalid={errors.endsAt ? true : undefined}
          aria-describedby={errors.endsAt ? "endsAt-error" : undefined}
          onChange={(event) => set("endsAt", event.target.value)}
        />
        {errors.endsAt ? (
          <Hint id="endsAt-error" variant="error" role="alert">
            {errors.endsAt}
          </Hint>
        ) : null}
      </div>
      <div className="flex items-center gap-2">
        <Checkbox
          id="edit-price-list-includes-tax"
          checked={values.includesTax}
          onCheckedChange={(checked) => set("includesTax", checked)}
        />
        <Label htmlFor="edit-price-list-includes-tax">{m.prices_include_tax()}</Label>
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
