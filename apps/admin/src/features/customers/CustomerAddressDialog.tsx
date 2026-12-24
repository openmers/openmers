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
  Label,
  toast,
} from "@openmers/ui"
import { useMutation } from "@tanstack/react-query"
import { type FormEvent, useState } from "react"
import { rpc } from "../../lib/api"
import { customerWriteMessage } from "../../lib/apiError"
import { m } from "../../paraglide/messages.js"
import { OrderAddressFields, readOrderAddress } from "../orders/OrderAddressFields"
import type { ContactAddress } from "./CustomerAddresses"

/** New address, or a correction; label and tax number, which the form does not show, are kept. */
export function CustomerAddressDialog({
  id,
  version,
  address,
  first,
  onClose,
  onSaved,
}: {
  id: string
  version: number
  address: ContactAddress | null
  /** The customer has no address yet, so this one starts as the default. */
  first: boolean
  onClose: () => void
  onSaved: () => Promise<unknown>
}) {
  const [shipping, setShipping] = useState(address?.isDefaultShipping ?? first)
  const [billing, setBilling] = useState(address?.isDefaultBilling ?? first)
  const save = useMutation({
    mutationFn: async (next: ReturnType<typeof readOrderAddress>) => {
      const { label, taxId, taxIdType } = address ?? {}
      await rpc.admin.customers.saveAddress({
        id,
        version,
        addressId: address?.id,
        address: { label, taxId, taxIdType, ...next },
        defaultShipping: shipping && !address?.isDefaultShipping,
        defaultBilling: billing && !address?.isDefaultBilling,
      })
      await onSaved()
    },
    onSuccess: () => {
      toast.success(m.address_saved())
      onClose()
    },
  })

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    save.mutate(readOrderAddress(new FormData(event.currentTarget)))
  }

  const defaults = [
    ["shipping", m.default_shipping_address(), shipping, setShipping, address?.isDefaultShipping],
    ["billing", m.default_billing_address(), billing, setBilling, address?.isDefaultBilling],
  ] as const

  return (
    <FocusModal open onOpenChange={(open) => !open && onClose()}>
      <FocusModalContent>
        <form onSubmit={submit} className="flex min-h-0 flex-1 flex-col">
          <FocusModalHeader>
            <FocusModalTitle>{address ? m.edit_address() : m.new_address()}</FocusModalTitle>
          </FocusModalHeader>
          <FocusModalBody className="flex flex-col gap-4 overflow-y-auto p-6">
            {save.error ? <Alert variant="error">{customerWriteMessage(save.error)}</Alert> : null}
            <OrderAddressFields
              idPrefix="customer-address"
              defaults={address ?? {}}
              anyCountry
              disabled={save.isPending}
            />
            {defaults.map(([key, label, checked, set, already]) => (
              <div key={key} className="flex items-center gap-2">
                <Checkbox
                  id={`customer-address-${key}`}
                  checked={checked}
                  disabled={already || save.isPending}
                  onCheckedChange={(next) => set(next === true)}
                />
                <Label htmlFor={`customer-address-${key}`}>{label}</Label>
              </div>
            ))}
          </FocusModalBody>
          <FocusModalFooter>
            <FocusModalClose asChild>
              <Button type="button" variant="secondary" disabled={save.isPending}>
                {m.cancel()}
              </Button>
            </FocusModalClose>
            <Button type="submit" isLoading={save.isPending}>
              {m.save_address()}
            </Button>
          </FocusModalFooter>
        </form>
      </FocusModalContent>
    </FocusModal>
  )
}
