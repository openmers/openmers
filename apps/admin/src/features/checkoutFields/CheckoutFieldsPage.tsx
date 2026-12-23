import {
  Alert,
  Button,
  Container,
  Heading,
  Label,
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
  Skeleton,
  toast,
} from "@openmers/ui"
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query"
import { useState } from "react"
import { rpc } from "../../lib/api"
import { toApiError } from "../../lib/apiError"
import { usePermissions } from "../../lib/permissions"
import { CheckoutOptions } from "./CheckoutOptions"

type Mode = "required" | "optional" | "hidden"
type CheckoutFields = Record<
  "company" | "addressLine2" | "phone" | "district" | "state" | "postalCode" | "taxId",
  Mode
>

const FIELDS: { key: keyof CheckoutFields; label: string }[] = [
  { key: "company", label: "Company" },
  { key: "addressLine2", label: "Address line 2" },
  { key: "phone", label: "Phone" },
  { key: "district", label: "District" },
  { key: "state", label: "State or region" },
  { key: "postalCode", label: "Postal code" },
  { key: "taxId", label: "Tax number" },
]

const MODES: { value: Mode; label: string }[] = [
  { value: "required", label: "Required" },
  { value: "optional", label: "Optional" },
  { value: "hidden", label: "Hidden" },
]

/** Settings → Checkout: address fields, tips, order numbers and the quantity limit of a channel. */
export function CheckoutFieldsPage() {
  return (
    <div className="flex flex-col gap-3">
      <AddressFields />
      <CheckoutOptions />
    </div>
  )
}

function AddressFields() {
  const query = useQuery(rpc.admin.checkout.fields.get.queryOptions())

  if (query.error) return <Alert variant="error">{toApiError(query.error).message}</Alert>
  if (!query.data) return <Skeleton className="h-48 w-full" />

  return (
    <Container className="flex flex-col gap-4">
      <Heading level="h2">Checkout fields</Heading>
      <CheckoutFieldsForm key={JSON.stringify(query.data)} saved={query.data} />
    </Container>
  )
}

function CheckoutFieldsForm({ saved }: { saved: CheckoutFields }) {
  const queryClient = useQueryClient()
  const { can } = usePermissions()
  const canWrite = can("settings:write")
  const [fields, setFields] = useState<CheckoutFields>(saved)
  const dirty = FIELDS.some(({ key }) => fields[key] !== saved[key])

  const save = useMutation({
    mutationFn: () => rpc.admin.checkout.fields.update(fields),
    onSuccess: () => {
      toast.success("Checkout fields saved")
      void queryClient.invalidateQueries({ queryKey: rpc.admin.checkout.fields.get.key() })
    },
    onError: (error) => toast.error(toApiError(error).message),
  })

  return (
    <div className="flex max-w-lg flex-col gap-3">
      <p className="text-sm text-muted-foreground">
        Choose which optional address fields shoppers see at checkout in this channel. E-mail,
        address, city and country stay required.
      </p>
      <fieldset className="flex flex-col gap-3" disabled={!canWrite || save.isPending}>
        {FIELDS.map(({ key, label }) => (
          <div key={key} className="flex items-center justify-between gap-4">
            <Label htmlFor={`checkout-field-${key}`}>{label}</Label>
            <Select
              value={fields[key]}
              onValueChange={(value) =>
                setFields((current) => ({ ...current, [key]: value as Mode }))
              }
            >
              <SelectTrigger id={`checkout-field-${key}`} className="w-40">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                {MODES.map((mode) => (
                  <SelectItem key={mode.value} value={mode.value}>
                    {mode.label}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
        ))}
      </fieldset>
      {canWrite ? (
        <div className="flex justify-end">
          <Button
            type="button"
            isLoading={save.isPending}
            disabled={!dirty}
            onClick={() => save.mutate()}
          >
            Save
          </Button>
        </div>
      ) : null}
    </div>
  )
}
