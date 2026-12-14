import {
  Alert,
  Button,
  FocusModal,
  FocusModalBody,
  FocusModalClose,
  FocusModalContent,
  FocusModalDescription,
  FocusModalFooter,
  FocusModalHeader,
  FocusModalTitle,
  Input,
  Label,
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
  Textarea,
  toast,
} from "@openmers/ui"
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query"
import { useNavigate } from "@tanstack/react-router"
import { type FormEvent, useState } from "react"
import { rpc } from "../../lib/api"
import { toApiError } from "../../lib/apiError"
import { formatMoney } from "../../lib/format"
import { AddLinePicker } from "./AddLinePicker"
import type { AmendmentAddition } from "./amendment"
import { OrderCustomerPicker, type PickedCustomer } from "./OrderCustomerPicker"

const ADDRESS = [
  { name: "firstName", label: "First name", required: false },
  { name: "lastName", label: "Last name", required: false },
  { name: "addressLine1", label: "Address", required: true },
  { name: "addressLine2", label: "Address line 2", required: false },
  { name: "city", label: "City", required: true },
  { name: "region", label: "Region", required: false },
  { name: "postalCode", label: "Postal code", required: false },
  { name: "country", label: "Country (2 letters)", required: true },
  { name: "phone", label: "Phone", required: false },
] as const

const NONE = "none"

/** "New order" action: a phone or bank-transfer order priced by the server; nothing is charged. */
export function OrderCreateDialog() {
  const [open, setOpen] = useState(false)
  const [customer, setCustomer] = useState<PickedCustomer | null>(null)
  const [lines, setLines] = useState<AmendmentAddition[]>([])
  const [payment, setPayment] = useState("")
  const [shipping, setShipping] = useState("")
  const [company, setCompany] = useState("")
  // A fresh key per attempt: a stored failure would otherwise replay on retry.
  const [key, setKey] = useState(() => crypto.randomUUID())
  const navigate = useNavigate()
  const queryClient = useQueryClient()
  const options = useQuery({ ...rpc.admin.orders.createOptions.queryOptions(), enabled: open })
  const companiesQuery = useQuery({
    ...rpc.admin.companies.forCustomer.queryOptions({
      input: { customerId: customer?.id ?? "" },
    }),
    enabled: open && customer !== null,
  })
  const create = useMutation({
    mutationFn: (input: Parameters<typeof rpc.admin.orders.create>[0]) =>
      rpc.admin.orders.create(input),
    onError: () => setKey(crypto.randomUUID()),
    onSuccess: (result) => {
      setOpen(false)
      setKey(crypto.randomUUID())
      setCustomer(null)
      setCompany("")
      setLines([])
      void queryClient.invalidateQueries({ queryKey: rpc.admin.orders.key() })
      void queryClient.invalidateQueries({ queryKey: rpc.admin.payments.key() })
      if (result.order) {
        toast.success(`Order ${result.order.number} created`)
        void navigate({ to: "/orders/$orderId", params: { orderId: result.order.id } })
      } else {
        const total = formatMoney(result.totals.gross, result.totals.currency)
        toast.success(`Awaiting bank transfer of ${total}, reference ${result.reservation}`)
      }
    },
  })

  const paymentCode = payment || options.data?.paymentMethods[0]?.code || ""
  // Physical goods need a method, so the first one is preselected; digital orders pick "No shipping".
  const shippingId = shipping || options.data?.shippingMethods[0]?.id || NONE
  const companies = companiesQuery.data?.items ?? []
  const needsCompany = customer !== null && companies.length >= 2
  const companyReady =
    customer === null || (!companiesQuery.isPending && (!needsCompany || company !== ""))

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (!customer || lines.length === 0 || !paymentCode || !companyReady) return
    const data = new FormData(event.currentTarget)
    const value = (name: string) => String(data.get(name) ?? "").trim()
    const address = Object.fromEntries(
      ADDRESS.map((field) => [field.name, value(field.name) || undefined]),
    )
    create.mutate({
      idempotencyKey: key,
      customer: customer.id,
      lines: lines.map((line) => ({ variant: line.variantId, quantity: line.quantity })),
      shippingAddress: {
        ...address,
        addressLine1: value("addressLine1"),
        city: value("city"),
        country: value("country").toUpperCase(),
      },
      shippingMethod: shippingId === NONE ? undefined : shippingId,
      paymentMethod: paymentCode,
      company: needsCompany ? company : undefined,
      note: value("note") || undefined,
    })
  }

  const error = create.error ? toApiError(create.error) : undefined
  const busy = create.isPending
  const ready = customer !== null && lines.length > 0 && paymentCode !== "" && companyReady

  return (
    <>
      <Button type="button" variant="secondary" size="small" onClick={() => setOpen(true)}>
        New order
      </Button>
      <FocusModal
        open={open}
        onOpenChange={(next) => {
          create.reset()
          setOpen(next)
        }}
      >
        <FocusModalContent>
          <form onSubmit={submit}>
            <FocusModalHeader>
              <FocusModalTitle>New order</FocusModalTitle>
            </FocusModalHeader>
            <FocusModalBody className="flex flex-col gap-4">
              <FocusModalDescription>
                Prices, tax and shipping come from the store. Nothing is charged: a bank transfer
                waits for confirmation, cash on delivery is placed awaiting payment.
              </FocusModalDescription>
              {error ? <Alert variant="error">{error.message}</Alert> : null}
              {options.error ? (
                <Alert variant="error">{toApiError(options.error).message}</Alert>
              ) : null}
              <div className="flex flex-col gap-1">
                <Label>Customer</Label>
                <OrderCustomerPicker
                  value={customer}
                  disabled={busy}
                  onChange={(next) => {
                    setCustomer(next)
                    setCompany("")
                  }}
                />
              </div>
              {needsCompany ? (
                <div className="flex flex-col gap-1">
                  <Label>Company</Label>
                  <Select value={company} onValueChange={setCompany} disabled={busy}>
                    <SelectTrigger aria-label="Company">
                      <SelectValue placeholder="Choose company" />
                    </SelectTrigger>
                    <SelectContent>
                      {companies.map((row) => (
                        <SelectItem key={row.id} value={row.id}>
                          {row.name}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </div>
              ) : null}
              <AddLinePicker additions={lines} disabled={busy} onChange={setLines} />
              <div className="grid grid-cols-2 gap-3">
                {ADDRESS.map((field) => (
                  <div key={field.name} className="flex flex-col gap-1">
                    <Label htmlFor={`new-order-${field.name}`}>{field.label}</Label>
                    <Input
                      id={`new-order-${field.name}`}
                      name={field.name}
                      autoComplete="off"
                      required={field.required}
                      disabled={busy}
                    />
                  </div>
                ))}
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div className="flex flex-col gap-1">
                  <Label>Shipping method</Label>
                  <Select value={shippingId} onValueChange={setShipping} disabled={busy}>
                    <SelectTrigger aria-label="Shipping method">
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value={NONE}>No shipping</SelectItem>
                      {(options.data?.shippingMethods ?? []).map((method) => (
                        <SelectItem key={method.id} value={method.id}>
                          {method.name}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </div>
                <div className="flex flex-col gap-1">
                  <Label>Payment method</Label>
                  <Select value={paymentCode} onValueChange={setPayment} disabled={busy}>
                    <SelectTrigger aria-label="Payment method">
                      <SelectValue placeholder="Choose" />
                    </SelectTrigger>
                    <SelectContent>
                      {(options.data?.paymentMethods ?? []).map((method) => (
                        <SelectItem key={method.code} value={method.code}>
                          {method.name}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </div>
              </div>
              <div className="flex flex-col gap-1">
                <Label htmlFor="new-order-note">Customer note</Label>
                <Textarea id="new-order-note" name="note" maxLength={5000} disabled={busy} />
              </div>
            </FocusModalBody>
            <FocusModalFooter>
              <FocusModalClose asChild>
                <Button type="button" variant="secondary" disabled={busy}>
                  Cancel
                </Button>
              </FocusModalClose>
              <Button type="submit" isLoading={busy} disabled={!ready}>
                Create order
              </Button>
            </FocusModalFooter>
          </form>
        </FocusModalContent>
      </FocusModal>
    </>
  )
}
