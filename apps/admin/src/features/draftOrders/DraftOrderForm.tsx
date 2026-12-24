import { Alert, Button, Heading, Input, Label, Skeleton, Textarea } from "@openmers/ui"
import { useQuery } from "@tanstack/react-query"
import { type FormEvent, useState } from "react"
import { rpc } from "../../lib/api"
import { toApiError } from "../../lib/apiError"
import { OrderAddressFields, readOrderAddress } from "../orders/OrderAddressFields"
import { OrderCustomerPicker } from "../orders/OrderCustomerPicker"
import { DraftLines } from "./DraftLines"
import { DraftTerms } from "./DraftTerms"
import { type DraftOrderInput, toInput, type Values } from "./draftOrderForm"

/** Everything a draft holds; saved as a whole. */
export function DraftOrderForm({
  initial,
  address,
  error,
  saving,
  onSave,
}: {
  initial: Values
  address: Record<string, unknown> | null
  error: string | null
  saving: boolean
  onSave: (input: DraftOrderInput) => void
}) {
  const [values, setValues] = useState(initial)
  const query = useQuery(rpc.admin.orders.createOptions.queryOptions())
  const options = query.data
  const currency = options?.currency ?? "USD"
  const input = toInput(values, currency)
  const change = (patch: Partial<Values>) => setValues((now) => ({ ...now, ...patch }))

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (!input) return
    const typed = readOrderAddress(new FormData(event.currentTarget))
    // an address without its first line is not one yet; the customer enters it when paying
    onSave({ ...input, shippingAddress: typed.addressLine1 ? typed : null })
  }

  if (query.error) return <Alert variant="error">{toApiError(query.error).message}</Alert>
  // amounts are read in the shop's currency, so nothing can be typed before it is known
  if (!options) return <Skeleton className="h-64" />
  return (
    <form className="flex flex-col gap-5" onSubmit={submit} noValidate>
      {error ? <Alert variant="error">{error}</Alert> : null}
      <div className="grid gap-3 sm:grid-cols-2">
        <div className="flex flex-col gap-1">
          <Label htmlFor="draft-customer">Customer</Label>
          <OrderCustomerPicker
            id="draft-customer"
            value={values.customer}
            disabled={saving}
            onChange={(customer) => change({ customer })}
          />
        </div>
        <div className="flex flex-col gap-1">
          <Label htmlFor="draft-email">E-mail for the payment link</Label>
          <Input
            id="draft-email"
            type="email"
            maxLength={254}
            placeholder={values.customer ? "The customer's address" : ""}
            value={values.email}
            onChange={(event) => change({ email: event.target.value })}
          />
        </div>
      </div>
      <Heading level="h3">Items</Heading>
      <DraftLines
        lines={values.lines}
        currency={currency}
        onChange={(lines) => change({ lines })}
      />
      <Heading level="h3">Discount and delivery</Heading>
      <DraftTerms
        values={values}
        currency={currency}
        methods={options.shippingMethods}
        onChange={change}
      />
      <Heading level="h3">Delivery address (optional)</Heading>
      <OrderAddressFields idPrefix="draft" disabled={saving} defaults={address ?? {}} anyCountry />
      <div className="flex flex-col gap-1">
        <Label htmlFor="draft-note">Note for the shop</Label>
        <Textarea
          id="draft-note"
          maxLength={5000}
          value={values.note}
          onChange={(event) => change({ note: event.target.value })}
        />
      </div>
      <div>
        <Button type="submit" isLoading={saving} disabled={!input || !options}>
          Save draft
        </Button>
      </div>
    </form>
  )
}
