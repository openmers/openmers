import { Button, Container, Copy, Heading, Text } from "@openmers/ui"
import { Pencil } from "@openmers/ui/icons"
import { Link } from "@tanstack/react-router"
import { useState } from "react"
import { usePermissions } from "../../lib/permissions"
import { lower } from "../../lib/text"
import { m } from "../../paraglide/messages.js"
import { addressLines } from "./addressLines"
import { ShippingAddressDialog } from "./ShippingAddressDialog"

type Address = Record<string, unknown> | null
type Buyer = {
  customerId: string
  name: string | null
  email: string | null
  shippingAddress: Address
  billingAddress: Address
  shippingMethod: string | null
  checkoutFields: { app: string; key: string; label: string; value: string; text?: string }[]
}

function AddressBlock({ title, address }: { title: string; address: Address }) {
  const lines = addressLines(address)
  if (lines.length === 0) return null
  return (
    <div className="flex flex-col gap-1">
      <div className="flex items-center justify-between gap-2">
        <Text size="small" weight="plus">
          {title}
        </Text>
        <Copy content={lines.join("\n")} aria-label={m.copy({ title: lower(title) })} />
      </div>
      <address className="text-sm whitespace-pre-line break-words text-muted-foreground not-italic">
        {lines.join("\n")}
      </address>
    </div>
  )
}

/** Who bought it, where it goes and with which shipping method. */
export function OrderBuyerCard({
  orderId,
  buyer,
  info = [],
  open,
}: {
  orderId: string
  buyer: Buyer
  /** Lines the shop's own apps keep on the order for its buyer. */
  info?: { label: string; value: string }[]
  /** Something is still to be sent, so the address can be corrected. */
  open: boolean
}) {
  const [editing, setEditing] = useState(false)
  const { can } = usePermissions()
  const shippingName = addressLines(buyer.shippingAddress)[0]
  const name = buyer.name ?? buyer.email ?? shippingName ?? m.customer()
  return (
    <Container className="flex flex-col gap-3">
      <Heading level="h3">{m.customer()}</Heading>
      <div className="flex min-w-0 flex-col">
        {can("customers:read") ? (
          <Link
            to="/customers/$customerId"
            params={{ customerId: buyer.customerId }}
            className="text-sm font-medium break-words hover:underline"
          >
            {name}
          </Link>
        ) : (
          <Text size="small" weight="plus" className="break-words">
            {name}
          </Text>
        )}
        {buyer.email && buyer.email !== name ? (
          <a href={`mailto:${buyer.email}`} className="text-sm break-words hover:underline">
            {buyer.email}
          </a>
        ) : null}
      </div>
      <AddressBlock title={m.shipping_address()} address={buyer.shippingAddress} />
      {open && buyer.shippingAddress && can("orders:write") ? (
        <>
          <Button
            type="button"
            size="small"
            variant="secondary"
            className="self-start"
            onClick={() => setEditing(true)}
          >
            <Pencil aria-hidden />
            {m.edit_address()}
          </Button>
          <ShippingAddressDialog
            orderId={orderId}
            address={buyer.shippingAddress}
            open={editing}
            onOpenChange={setEditing}
          />
        </>
      ) : null}
      {buyer.shippingMethod ? (
        <Text size="small" className="text-muted-foreground">
          {m.shipping_method_2({ shippingMethod: buyer.shippingMethod })}
        </Text>
      ) : null}
      <AddressBlock title={m.billing_address()} address={buyer.billingAddress} />
      {info.length > 0 ? (
        <dl className="text-sm flex flex-col gap-1">
          {info.map(({ label, value }) => (
            <div key={label} className="flex flex-wrap gap-x-2">
              <dt className="text-muted-foreground">{m.shown_to_the_buyer({ label })}</dt>
              <dd className="whitespace-pre-line break-words">{value}</dd>
            </div>
          ))}
        </dl>
      ) : null}
      {buyer.checkoutFields.length > 0 ? (
        <dl className="text-sm flex flex-col gap-1">
          {buyer.checkoutFields.map(({ app, key, label, value, text }) => (
            <div key={`${app}.${key}`} className="flex flex-wrap gap-x-2">
              <dt className="text-muted-foreground">{label}:</dt>
              <dd className="break-words">{text ?? value}</dd>
            </div>
          ))}
        </dl>
      ) : null}
    </Container>
  )
}
