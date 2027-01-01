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
  toast,
} from "@openmers/ui"
import { useMutation, useQueryClient } from "@tanstack/react-query"
import type { FormEvent } from "react"
import { rpc } from "../../lib/api"
import { toApiError } from "../../lib/apiError"
import { m } from "../../paraglide/messages.js"

const IN_USE = m.this_variant_has_an_open_reservation_or_order()

/** Changes a variant's bundle factor; the server refuses while the variant has open reservations or orders. */
export function ChangeUnitFactorDialog({
  variantId,
  sku,
  onClose,
}: {
  variantId: string
  sku: string
  onClose: () => void
}) {
  const queryClient = useQueryClient()
  const change = useMutation({
    mutationFn: (unitFactor: number) =>
      rpc.admin.products.variants.changeUnitFactor({ variantId, unitFactor }),
    onSuccess: () => {
      toast.success(m.unit_factor_changed())
      onClose()
      void queryClient.invalidateQueries({ queryKey: rpc.admin.products.key() })
    },
  })

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    change.mutate(Number(new FormData(event.currentTarget).get("unitFactor")))
  }

  // `toApiError` hides server text; `CONFLICT` here always means the variant is still in use.
  const error = change.error
    ? toApiError(change.error).code === "CONFLICT"
      ? IN_USE
      : toApiError(change.error).message
    : null
  const inputId = `unit-factor-${variantId}`
  return (
    <FocusModal open onOpenChange={onClose}>
      <FocusModalContent>
        <form onSubmit={submit}>
          <FocusModalHeader>
            <FocusModalTitle>{m.change_unit_factor_2({ sku })}</FocusModalTitle>
          </FocusModalHeader>
          <FocusModalBody className="flex flex-col gap-3">
            <FocusModalDescription>
              {m.stock_units_one_sale_of_this_variant_uses()}
            </FocusModalDescription>
            {error ? (
              <Alert variant="error" role="alert">
                {error}
              </Alert>
            ) : null}
            <div className="flex flex-col gap-1">
              <Label htmlFor={inputId}>{m.unit_factor()}</Label>
              <Input id={inputId} name="unitFactor" type="number" min={1} step={1} required />
            </div>
          </FocusModalBody>
          <FocusModalFooter>
            <FocusModalClose asChild>
              <Button type="button" variant="secondary" disabled={change.isPending}>
                {m.cancel()}
              </Button>
            </FocusModalClose>
            <Button type="submit" isLoading={change.isPending}>
              {m.change()}
            </Button>
          </FocusModalFooter>
        </form>
      </FocusModalContent>
    </FocusModal>
  )
}
