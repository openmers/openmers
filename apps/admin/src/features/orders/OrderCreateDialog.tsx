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
  Label,
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
  Switch,
  Textarea,
  toast,
} from "@openmers/ui"
import { Plus } from "@openmers/ui/icons"
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query"
import { useNavigate } from "@tanstack/react-router"
import { type FormEvent, useId, useState } from "react"
import { RpcError, rpc } from "../../lib/api"
import { toApiError } from "../../lib/apiError"
import { formatMoney } from "../../lib/format"
import { m } from "../../paraglide/messages.js"
import { AddLinePicker } from "./AddLinePicker"
import type { AmendmentAddition } from "./amendment"
import { OrderAddressFields, readOrderAddress } from "./OrderAddressFields"
import { isCompanyBlocked, OrderCompanySelect } from "./OrderCompanySelect"
import { OrderCustomerPicker, type PickedCustomer } from "./OrderCustomerPicker"
import { reference } from "./PendingTransfersCard"

const NONE = "none"

/** "New order" action: a phone or bank-transfer order priced by the server; nothing is charged. */
export function OrderCreateDialog({ forCustomer = null }: { forCustomer?: PickedCustomer | null }) {
  const [open, setOpen] = useState(false)
  const [customer, setCustomer] = useState(forCustomer)
  const [lines, setLines] = useState<AmendmentAddition[]>([])
  const [payment, setPayment] = useState("")
  const [shipping, setShipping] = useState("")
  const [company, setCompany] = useState("")
  const [billingDiffers, setBillingDiffers] = useState(false)
  // Idempotency key, kept across ambiguous failures and renewed after a definite refusal.
  const [key, setKey] = useState(() => crypto.randomUUID())
  const customerId = useId()
  const shippingId_ = useId()
  const paymentId = useId()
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
    // Renew only after a definite server refusal (a stored failure would replay on retry); network
    // errors and 5xx may have succeeded server-side, so the same key keeps a retry idempotent.
    onError: (failure) => {
      const { code } = toApiError(failure)
      if (failure instanceof RpcError && code !== "INTERNAL") setKey(crypto.randomUUID())
    },
    onSuccess: (result) => {
      setOpen(false)
      setKey(crypto.randomUUID())
      setCustomer(forCustomer)
      setCompany("")
      setBillingDiffers(false)
      setLines([])
      void queryClient.invalidateQueries({ queryKey: rpc.admin.orders.key() })
      void queryClient.invalidateQueries({ queryKey: rpc.admin.payments.key() })
      if (result.order) {
        toast.success(m.order_created({ number: result.order.number }))
        void navigate({ to: "/orders/$orderId", params: { orderId: result.order.id } })
      } else {
        const total = formatMoney(result.totals.gross, result.totals.currency)
        toast.success(
          m.awaiting_bank_transfer_of_reference({
            total,
            reservation: reference(result.reservation),
          }),
        )
      }
    },
  })

  const paymentCode = payment || options.data?.paymentMethods[0]?.code || ""
  // Physical goods need a method, so the first one is preselected; digital orders pick "No shipping".
  const shippingId = shipping || options.data?.shippingMethods[0]?.id || NONE
  const companies = companiesQuery.data?.items ?? []
  const needsCompany = customer !== null && companies.length >= 2
  const singleBlocked =
    customer !== null && companies.length === 1 && isCompanyBlocked(companies[0]!)
  const companyReady =
    customer === null ||
    (!companiesQuery.isPending && !singleBlocked && (!needsCompany || company !== ""))

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (!customer || lines.length === 0 || !paymentCode || !companyReady) return
    const data = new FormData(event.currentTarget)
    const value = (name: string) => String(data.get(name) ?? "").trim()
    create.mutate({
      idempotencyKey: key,
      customer: customer.id,
      lines: lines.map((line) => ({ variant: line.variantId, quantity: line.quantity })),
      shippingAddress: readOrderAddress(data),
      billingAddress: billingDiffers ? readOrderAddress(data, "billing_") : undefined,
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
        <Plus aria-hidden />
        {m.new_order()}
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
              <FocusModalTitle>{m.new_order()}</FocusModalTitle>
            </FocusModalHeader>
            <FocusModalBody className="flex flex-col gap-4">
              <FocusModalDescription>
                {m.prices_tax_and_shipping_come_from_the_store()}
              </FocusModalDescription>
              {error ? <Alert variant="error">{error.message}</Alert> : null}
              {options.error ? (
                <Alert variant="error">{toApiError(options.error).message}</Alert>
              ) : null}
              <div className="flex flex-col gap-1">
                <Label htmlFor={customerId}>{m.customer()}</Label>
                <OrderCustomerPicker
                  id={customerId}
                  value={customer}
                  disabled={busy}
                  onChange={(next) => {
                    setCustomer(next)
                    setCompany("")
                  }}
                />
              </div>
              <OrderCompanySelect
                companies={companies}
                value={company}
                onChange={setCompany}
                disabled={busy}
              />
              <AddLinePicker additions={lines} disabled={busy} onChange={setLines} />
              <OrderAddressFields idPrefix="new-order" disabled={busy} />
              <div className="flex items-center gap-2">
                <Switch
                  id="new-order-billing-differs"
                  aria-label={m.billing_address_differs()}
                  checked={billingDiffers}
                  onCheckedChange={setBillingDiffers}
                  disabled={busy}
                />
                <Label htmlFor="new-order-billing-differs">{m.billing_address_differs()}</Label>
              </div>
              {billingDiffers ? (
                <OrderAddressFields
                  idPrefix="new-order-billing"
                  namePrefix="billing_"
                  disabled={busy}
                />
              ) : null}
              <div className="grid grid-cols-2 gap-3">
                <div className="flex flex-col gap-1">
                  <Label htmlFor={shippingId_}>{m.shipping_method()}</Label>
                  <Select value={shippingId} onValueChange={setShipping} disabled={busy}>
                    <SelectTrigger id={shippingId_}>
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value={NONE}>{m.no_shipping()}</SelectItem>
                      {(options.data?.shippingMethods ?? []).map((method) => (
                        <SelectItem key={method.id} value={method.id}>
                          {method.name}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </div>
                <div className="flex flex-col gap-1">
                  <Label htmlFor={paymentId}>{m.payment_method()}</Label>
                  <Select value={paymentCode} onValueChange={setPayment} disabled={busy}>
                    <SelectTrigger id={paymentId}>
                      <SelectValue placeholder={m.choose()} />
                    </SelectTrigger>
                    <SelectContent>
                      {(options.data?.paymentMethods ?? []).map((method) => (
                        <SelectItem key={method.code} value={method.code}>
                          {method.name}
                          {method.fee > 0
                            ? ` (+${formatMoney(method.fee, options.data?.currency ?? "")})`
                            : ""}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </div>
              </div>
              <div className="flex flex-col gap-1">
                <Label htmlFor="new-order-note">{m.customer_note()}</Label>
                <Textarea id="new-order-note" name="note" maxLength={5000} disabled={busy} />
              </div>
            </FocusModalBody>
            <FocusModalFooter>
              <FocusModalClose asChild>
                <Button type="button" variant="secondary" disabled={busy}>
                  {m.cancel()}
                </Button>
              </FocusModalClose>
              <Button type="submit" isLoading={busy} disabled={!ready}>
                <Plus aria-hidden />
                {m.create_order()}
              </Button>
            </FocusModalFooter>
          </form>
        </FocusModalContent>
      </FocusModal>
    </>
  )
}
