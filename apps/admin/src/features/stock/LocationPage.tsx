import { Alert, Checkbox, Hint, Input, Label, toast } from "@openmers/ui"
import { useMutation, useQueryClient } from "@tanstack/react-query"
import { useNavigate } from "@tanstack/react-router"
import { useState } from "react"
import { SettingsForm } from "../../components/SettingsForm"
import { rpc } from "../../lib/api"
import { toApiError } from "../../lib/apiError"
import { m } from "../../paraglide/messages.js"
import { DeleteLocation } from "./DeleteLocation"
import {
  emptyLocation,
  type LocationValues,
  locationValues,
  type StockLocation,
  toCreateInput,
} from "./stockForm"

type TextField = {
  name: keyof LocationValues
  label: string
  hint?: string
  placeholder?: string
}

const textFields: TextField[] = [
  { name: "name", label: m.name(), placeholder: m.main_warehouse() },
  { name: "addressLine1", label: m.address_line_1() },
  { name: "addressLine2", label: m.address_line_2() },
  { name: "city", label: m.city() },
  { name: "region", label: m.region() },
  { name: "district", label: m.district() },
  { name: "postalCode", label: m.postal_code() },
  { name: "countryCode", label: m.country_code(), hint: m.two_letter_iso_code_e_g_tr() },
]

/** Adds a warehouse, or changes or deletes `location`; mount it with a `key` per location. */
export function LocationPage({
  location,
  canWrite,
}: {
  location?: StockLocation
  canWrite: boolean
}) {
  const queryClient = useQueryClient()
  const navigate = useNavigate()
  const [start] = useState<LocationValues>(() =>
    location ? locationValues(location) : emptyLocation,
  )
  const [values, setValues] = useState(start)
  const [touched, setTouched] = useState(false)
  const save = useMutation({
    mutationFn: async () => {
      const input = toCreateInput(values)
      if (location) {
        await rpc.admin.stock.locations.update({ publicId: location.publicId, patch: input })
      } else {
        await rpc.admin.stock.locations.create(input)
      }
    },
    onSuccess: () => {
      toast.success(location ? m.location_saved() : m.location_created())
      void queryClient.invalidateQueries({ queryKey: rpc.admin.stock.locations.key() })
      void navigate({ to: "/settings/stock", ignoreBlocker: true })
    },
  })
  const error = save.error ? toApiError(save.error).message : null

  const set = (name: keyof LocationValues, value: string | boolean) =>
    setValues((current) => ({ ...current, [name]: value }))

  const named = values.name.trim() !== ""
  const nameError = touched && !named ? m.name_is_required() : undefined

  return (
    <SettingsForm
      title={location ? m.edit_location() : m.create_location()}
      closeTo="/settings/stock"
      canSave={canWrite}
      dirty={named && JSON.stringify(values) !== JSON.stringify(start)}
      isPending={save.isPending}
      onSave={() => save.mutate()}
      extra={location ? <DeleteLocation location={location} /> : null}
    >
      {error ? (
        <Alert variant="error" role="alert">
          {error}
        </Alert>
      ) : null}
      {textFields.map((field) => {
        const fieldError = field.name === "name" ? nameError : undefined
        const maxLength = field.name === "postalCode" ? 20 : field.name === "countryCode" ? 2 : 200
        return (
          <div key={field.name} className="flex flex-col gap-1">
            <Label htmlFor={field.name}>{field.label}</Label>
            <Input
              id={field.name}
              maxLength={maxLength}
              value={String(values[field.name])}
              placeholder={field.placeholder}
              aria-invalid={fieldError ? true : undefined}
              aria-describedby={fieldError ? `${field.name}-error` : undefined}
              onBlur={field.name === "name" ? () => setTouched(true) : undefined}
              onChange={(event) => set(field.name, event.target.value)}
            />
            {fieldError ? (
              <Hint id={`${field.name}-error`} variant="error" role="alert">
                {fieldError}
              </Hint>
            ) : null}
            {field.hint ? <Hint>{field.hint}</Hint> : null}
          </div>
        )
      })}
      <div className="flex flex-col gap-1">
        <Label htmlFor="channelPriority">{m.channel_priority()}</Label>
        <Input
          id="channelPriority"
          inputMode="numeric"
          value={values.channelPriority}
          placeholder={m.optional()}
          aria-describedby="channelPriority-hint"
          onChange={(event) => set("channelPriority", event.target.value)}
        />
        <Hint id="channelPriority-hint">{m.orders_take_stock_from_the_lowest_number_first()}</Hint>
      </div>
      <div className="flex flex-col gap-1">
        <Label htmlFor="fulfillmentEmail">{m.packing_partner_email()}</Label>
        <Input
          id="fulfillmentEmail"
          type="email"
          maxLength={254}
          value={values.fulfillmentEmail}
          placeholder={m.optional()}
          aria-describedby="fulfillmentEmail-hint"
          onChange={(event) => set("fulfillmentEmail", event.target.value)}
        />
        <Hint id="fulfillmentEmail-hint">{m.packing_partner_email_hint()}</Hint>
      </div>
      <div className="flex items-center gap-2">
        <Checkbox
          id="active"
          checked={values.active}
          onCheckedChange={(checked) => set("active", checked)}
        />
        <Label htmlFor="active">{m.active()}</Label>
      </div>
      <div className="flex items-center gap-2">
        <Checkbox
          id="pickupEnabled"
          checked={values.pickupEnabled}
          onCheckedChange={(checked) => set("pickupEnabled", checked)}
        />
        <Label htmlFor="pickupEnabled">{m.pickup_enabled()}</Label>
      </div>
    </SettingsForm>
  )
}
