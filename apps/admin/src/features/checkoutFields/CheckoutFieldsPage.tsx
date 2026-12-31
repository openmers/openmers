import {
  Alert,
  Button,
  Container,
  Label,
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
  SkeletonCard,
  toast,
} from "@openmers/ui"
import { Palette } from "@openmers/ui/icons"
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query"
import { useState } from "react"
import { LinkRow, LinkRows } from "../../components/LinkRows"
import { SettingsPage, SettingsSection } from "../../components/SettingsPage"
import { rpc } from "../../lib/api"
import { toApiError } from "../../lib/apiError"
import { usePermissions } from "../../lib/permissions"
import { m } from "../../paraglide/messages.js"
import { CheckoutOptions } from "./CheckoutOptions"

type Mode = "required" | "optional" | "hidden"
type CheckoutFields = Record<
  "company" | "addressLine2" | "phone" | "district" | "state" | "postalCode" | "taxId",
  Mode
>

const FIELDS: { key: keyof CheckoutFields; label: string }[] = [
  { key: "company", label: m.company() },
  { key: "addressLine2", label: m.address_line_2() },
  { key: "phone", label: m.phone() },
  { key: "district", label: m.district() },
  { key: "state", label: m.state_or_region() },
  { key: "postalCode", label: m.postal_code() },
  { key: "taxId", label: m.tax_number() },
]

const MODES: { value: Mode; label: string }[] = [
  { value: "required", label: m.required() },
  { value: "optional", label: m.optional() },
  { value: "hidden", label: m.hidden() },
]

/** Settings → Checkout: address fields, tips, order numbers and the quantity limit of a channel. */
export function CheckoutFieldsPage() {
  return (
    <SettingsPage title={m.checkout()}>
      <LinkRows label={m.look_of_the_checkout()}>
        <LinkRow
          link={{ to: "/settings/theme/$section", params: { section: "checkout" } }}
          icon={Palette}
          title={m.look_of_the_checkout()}
          hint={m.look_of_the_checkout_hint()}
        />
      </LinkRows>
      <SettingsSection
        title={m.checkout_fields()}
        hint={m.choose_which_optional_address_fields_shoppers_see_at()}
      >
        <AddressFields />
      </SettingsSection>
      <CheckoutOptions />
    </SettingsPage>
  )
}

function AddressFields() {
  const query = useQuery(rpc.admin.checkout.fields.get.queryOptions())

  if (query.error) return <Alert variant="error">{toApiError(query.error).message}</Alert>
  if (!query.data) return <SkeletonCard className="h-48" />

  return <CheckoutFieldsForm key={JSON.stringify(query.data)} saved={query.data} />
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
      toast.success(m.checkout_fields_saved())
      void queryClient.invalidateQueries({ queryKey: rpc.admin.checkout.fields.get.key() })
    },
    onError: (error) => toast.error(toApiError(error).message),
  })

  return (
    <Container className="flex flex-col gap-3 pt-1">
      <fieldset
        className="flex flex-col divide-y divide-border"
        disabled={!canWrite || save.isPending}
      >
        {FIELDS.map(({ key, label }) => (
          <div key={key} className="flex items-center justify-between gap-4 py-3">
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
            {m.save()}
          </Button>
        </div>
      ) : null}
    </Container>
  )
}
