import { Badge, Button, Container, Heading, Hint, Text, toast } from "@openmers/ui"
import { Pencil, Plus, Trash2 } from "@openmers/ui/icons"
import { useMutation } from "@tanstack/react-query"
import { useState } from "react"
import { rpc } from "../../lib/api"
import { customerWriteMessage } from "../../lib/apiError"
import { m } from "../../paraglide/messages.js"
import { CustomerAddressDialog } from "./CustomerAddressDialog"
import type { Contact } from "./CustomerContact"

export type ContactAddress = Contact["addresses"][number]

const lines = (address: ContactAddress) =>
  [
    [address.firstName, address.lastName].filter(Boolean).join(" "),
    address.company,
    address.addressLine1,
    address.addressLine2,
    [address.district, address.postalCode, address.city, address.region].filter(Boolean).join(" "),
    address.country,
    address.phone,
  ].filter((line): line is string => Boolean(line))

/** The customer's address book. Placed orders keep the address they were placed with. */
export function CustomerAddresses({
  id,
  contact,
  canWrite,
  onSaved,
}: {
  id: string
  contact: Contact
  canWrite: boolean
  onSaved: () => Promise<unknown>
}) {
  const [editing, setEditing] = useState<ContactAddress | "new" | null>(null)
  const [deleting, setDeleting] = useState<string | null>(null)
  const remove = useMutation({
    mutationFn: async (addressId: string) => {
      await rpc.admin.customers.deleteAddress({ id, addressId, version: contact.version })
      await onSaved()
    },
    onSuccess: () => toast.success(m.address_deleted()),
    onError: (error) => toast.error(customerWriteMessage(error)),
    onSettled: () => setDeleting(null),
  })

  return (
    <Container className="flex flex-col gap-3">
      <div className="flex items-center justify-between gap-2">
        <Heading level="h3">{m.addresses()}</Heading>
        {canWrite ? (
          <Button size="small" variant="secondary" onClick={() => setEditing("new")}>
            <Plus aria-hidden />
            {m.add_address()}
          </Button>
        ) : null}
      </div>
      {contact.addresses.length === 0 ? <Hint>{m.no_saved_address()}</Hint> : null}
      {contact.addresses.map((address) => (
        <div key={address.id} className="flex flex-col gap-1 border-t pt-3">
          <div className="flex flex-wrap gap-1">
            {address.label ? <Badge>{address.label}</Badge> : null}
            {address.isDefaultShipping ? <Badge>{m.default_shipping()}</Badge> : null}
            {address.isDefaultBilling ? <Badge>{m.default_billing()}</Badge> : null}
          </div>
          <Text size="small" className="whitespace-pre-line">
            {lines(address).join("\n")}
          </Text>
          {canWrite ? (
            <div className="flex gap-2">
              <Button
                size="small"
                variant="secondary"
                aria-label={m.edit_address_2({ addressLine1: address.addressLine1 })}
                onClick={() => setEditing(address)}
              >
                <Pencil aria-hidden />
                {m.edit()}
              </Button>
              {deleting === address.id ? (
                <Button
                  size="small"
                  variant="danger"
                  isLoading={remove.isPending}
                  onClick={() => remove.mutate(address.id)}
                >
                  <Trash2 aria-hidden />
                  {m.yes_delete_it()}
                </Button>
              ) : (
                <Button
                  size="small"
                  variant="secondary"
                  aria-label={m.delete_address({ addressLine1: address.addressLine1 })}
                  onClick={() => setDeleting(address.id)}
                >
                  <Trash2 aria-hidden />
                  {m.delete()}
                </Button>
              )}
            </div>
          ) : null}
        </div>
      ))}
      {editing ? (
        <CustomerAddressDialog
          id={id}
          version={contact.version}
          address={editing === "new" ? null : editing}
          first={contact.addresses.length === 0}
          onClose={() => setEditing(null)}
          onSaved={onSaved}
        />
      ) : null}
    </Container>
  )
}
