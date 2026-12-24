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
  { name: "name", label: "Name", placeholder: "Main warehouse" },
  { name: "addressLine1", label: "Address line 1" },
  { name: "addressLine2", label: "Address line 2" },
  { name: "city", label: "City" },
  { name: "region", label: "Region" },
  { name: "district", label: "District" },
  { name: "postalCode", label: "Postal code" },
  { name: "countryCode", label: "Country code", hint: "Two-letter ISO code, e.g. TR." },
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
      toast.success(location ? "Location saved" : "Location created")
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
    (touched || submitted) && values.name.trim() === "" ? "Name is required." : undefined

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
            <FocusModalTitle>{location ? "Edit location" : "Create location"}</FocusModalTitle>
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
              <Label htmlFor="channelPriority">Channel priority</Label>
              <Input
                id="channelPriority"
                inputMode="numeric"
                value={values.channelPriority}
                placeholder="Optional"
                aria-describedby="channelPriority-hint"
                onChange={(event) => set("channelPriority", event.target.value)}
              />
              <Hint id="channelPriority-hint">Orders take stock from the lowest number first.</Hint>
            </div>
            <div className="flex items-center gap-2">
              <Checkbox
                id="active"
                checked={values.active}
                onCheckedChange={(checked) => set("active", checked)}
              />
              <Label htmlFor="active">Active</Label>
            </div>
            <div className="flex items-center gap-2">
              <Checkbox
                id="pickupEnabled"
                checked={values.pickupEnabled}
                onCheckedChange={(checked) => set("pickupEnabled", checked)}
              />
              <Label htmlFor="pickupEnabled">Pickup enabled</Label>
            </div>
          </FocusModalBody>
          <FocusModalFooter>
            <FocusModalClose asChild>
              <Button type="button" variant="secondary" disabled={save.isPending}>
                Cancel
              </Button>
            </FocusModalClose>
            <Button type="submit" isLoading={save.isPending} disabled={values.name.trim() === ""}>
              {location ? "Save" : "Create location"}
            </Button>
          </FocusModalFooter>
        </form>
      </FocusModalContent>
    </FocusModal>
  )
}
