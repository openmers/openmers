import {
  Button,
  FocusModal,
  FocusModalBody,
  FocusModalClose,
  FocusModalContent,
  FocusModalFooter,
  FocusModalHeader,
  FocusModalTitle,
  Text,
  toast,
} from "@openmers/ui"
import { useMutation, useQueryClient } from "@tanstack/react-query"
import type { FormEvent } from "react"
import { rpc } from "../../lib/api"
import { toApiError } from "../../lib/apiError"
import { m } from "../../paraglide/messages.js"
import { OrderAddressFields, readOrderAddress } from "./OrderAddressFields"

/** Corrects a typo in where the order goes; fields the form does not show are kept as they are. */
export function ShippingAddressDialog({
  orderId,
  address,
  open,
  onOpenChange,
}: {
  orderId: string
  address: Record<string, unknown>
  open: boolean
  onOpenChange: (open: boolean) => void
}) {
  const queryClient = useQueryClient()
  const save = useMutation({
    mutationFn: (next: ReturnType<typeof readOrderAddress>) =>
      rpc.admin.orders.setShippingAddress({ id: orderId, address: { ...address, ...next } }),
    onSuccess: () => {
      toast.success(m.address_saved())
      onOpenChange(false)
      void queryClient.invalidateQueries({
        queryKey: rpc.admin.orders.get.key({ input: { id: orderId } }),
      })
    },
    onError: (error) => toast.error(toApiError(error).message),
  })

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    save.mutate(readOrderAddress(new FormData(event.currentTarget)))
  }

  return (
    <FocusModal open={open} onOpenChange={onOpenChange}>
      <FocusModalContent>
        <form onSubmit={submit} className="flex min-h-0 flex-1 flex-col">
          <FocusModalHeader>
            <FocusModalTitle>{m.edit_shipping_address()}</FocusModalTitle>
          </FocusModalHeader>
          <FocusModalBody className="flex flex-col gap-4 overflow-y-auto p-6">
            <Text size="small" className="text-muted-foreground">
              {m.the_amounts_and_tax_of_the_order_stay()}
            </Text>
            <OrderAddressFields idPrefix="ship-to" defaults={address} disabled={save.isPending} />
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
