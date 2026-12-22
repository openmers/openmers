import { Container, Copy, Heading, Text } from "@openmers/ui"
import { Link } from "@tanstack/react-router"
import { usePermissions } from "../../lib/permissions"
import { addressLines } from "./addressLines"

type Address = Record<string, unknown> | null
type Buyer = {
  customerId: string
  name: string | null
  email: string | null
  shippingAddress: Address
  billingAddress: Address
  shippingMethod: string | null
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
        <Copy content={lines.join("\n")} aria-label={`Copy ${title.toLowerCase()}`} />
      </div>
      <address className="txt-small whitespace-pre-line break-words text-muted-foreground not-italic">
        {lines.join("\n")}
      </address>
    </div>
  )
}

/** Who bought it, where it goes and with which shipping method. */
export function OrderBuyerCard({ buyer }: { buyer: Buyer }) {
  const { can } = usePermissions()
  const shippingName = addressLines(buyer.shippingAddress)[0]
  const name = buyer.name ?? buyer.email ?? shippingName ?? "Customer"
  return (
    <Container className="flex flex-col gap-3">
      <Heading level="h3">Customer</Heading>
      <div className="flex min-w-0 flex-col">
        {can("customers:read") ? (
          <Link
            to="/customers/$customerId"
            params={{ customerId: buyer.customerId }}
            className="txt-compact-small-plus break-words hover:underline"
          >
            {name}
          </Link>
        ) : (
          <Text size="small" weight="plus" className="break-words">
            {name}
          </Text>
        )}
        {buyer.email && buyer.email !== name ? (
          <a href={`mailto:${buyer.email}`} className="txt-small break-words hover:underline">
            {buyer.email}
          </a>
        ) : null}
      </div>
      <AddressBlock title="Shipping address" address={buyer.shippingAddress} />
      {buyer.shippingMethod ? (
        <Text size="small" className="text-muted-foreground">
          Shipping method: {buyer.shippingMethod}
        </Text>
      ) : null}
      <AddressBlock title="Billing address" address={buyer.billingAddress} />
    </Container>
  )
}
