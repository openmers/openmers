import {
  Alert,
  Button,
  Checkbox,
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
  toast,
} from "@openmers/ui"
import { useMutation, useQueryClient } from "@tanstack/react-query"
import { useState } from "react"
import { rpc } from "../../lib/api"
import { toApiError } from "../../lib/apiError"
import { m } from "../../paraglide/messages.js"
import {
  type CreateLocationInput,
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

/** Adds a warehouse, or changes `location`; mount it with a `key` per location. */
export function LocationDialog({
  location,
  open,
  onOpenChange,
}: {
  location?: StockLocation
  open: boolean
  onOpenChange: (open: boolean) => void
}) {
  const queryClient = useQueryClient()
  const [values, setValues] = useState<LocationValues>(
    location ? locationValues(location) : emptyLocation,
  )
  const [error, setError] = useState<string | null>(null)
  const [touched, setTouched] = useState(false)
  const [submitted, setSubmitted] = useState(false)
  const save = useMutation({
    mutationFn: async (input: CreateLocationInput) => {
      if (location) {
        await rpc.admin.stock.locations.update({ publicId: location.publicId, patch: input })
      } else {
        await rpc.admin.stock.locations.create(input)
      }
    },
    onSuccess: () => {
      toast.success(location ? m.location_saved() : m.location_created())
      void queryClient.invalidateQueries({ queryKey: rpc.admin.stock.locations.key() })
      if (!location) setValues(emptyLocation)
      setError(null)
      setTouched(false)
      setSubmitted(false)
      onOpenChange(false)
    },
    onError: (failure) => setError(toApiError(failure).message),
  })

  const set = (name: keyof LocationValues, value: string | boolean) =>
    setValues((current) => ({ ...current, [name]: value }))

  const nameError =
    (touched || submitted) && values.name.trim() === "" ? m.name_is_required() : undefined

  return (
    <FocusModal
      open={open}
      onOpenChange={(next) => {
        if (!next) {
          setError(null)
          setTouched(false)
          setSubmitted(false)
        }
        onOpenChange(next)
      }}
    >
      <FocusModalContent>
        <form
          noValidate
          onSubmit={(event) => {
            event.preventDefault()
            setSubmitted(true)
            if (values.name.trim() !== "") save.mutate(toCreateInput(values))
          }}
        >
          <FocusModalHeader>
            <FocusModalTitle>{location ? m.edit_location() : m.create_location()}</FocusModalTitle>
          </FocusModalHeader>
          <FocusModalBody className="flex flex-col gap-3">
            {error ? (
              <Alert variant="error" role="alert">
                {error}
              </Alert>
            ) : null}
            {textFields.map((field) => {
              const fieldError = field.name === "name" ? nameError : undefined
              const maxLength =
                field.name === "postalCode" ? 20 : field.name === "countryCode" ? 2 : 200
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
              <Hint id="channelPriority-hint">
                {m.orders_take_stock_from_the_lowest_number_first()}
              </Hint>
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
          </FocusModalBody>
          <FocusModalFooter>
            <FocusModalClose asChild>
              <Button type="button" variant="secondary" disabled={save.isPending}>
                {m.cancel()}
              </Button>
            </FocusModalClose>
            <Button type="submit" isLoading={save.isPending} disabled={values.name.trim() === ""}>
              {location ? m.save() : m.create_location()}
            </Button>
          </FocusModalFooter>
        </form>
      </FocusModalContent>
    </FocusModal>
  )
}
