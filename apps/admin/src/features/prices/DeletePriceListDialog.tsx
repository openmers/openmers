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
  toast,
} from "@openmers/ui"
import { Trash2 } from "@openmers/ui/icons"
import { useMutation, useQueryClient } from "@tanstack/react-query"
import { useState } from "react"
import { rpc } from "../../lib/api"
import { apiErrorCode, toApiError } from "../../lib/apiError"
import { m } from "../../paraglide/messages.js"
import type { PriceList } from "./priceForm"

/** Confirms deleting a non-base list; the API's 409 for base lists is surfaced in the dialog. */
export function DeletePriceListDialog({
  list,
  onClose,
  onDeleted,
}: {
  list: PriceList
  onClose: () => void
  onDeleted: () => void
}) {
  const queryClient = useQueryClient()
  const [error, setError] = useState<string | null>(null)
  const remove = useMutation({
    mutationFn: () => rpc.admin.priceLists.delete({ publicId: list.publicId }),
    onSuccess: () => {
      toast.success(m.price_list_deleted())
      void queryClient.invalidateQueries({ queryKey: rpc.admin.priceLists.key() })
      onDeleted()
    },
    onError: (failure) => {
      setError(
        apiErrorCode(failure) === "CONFLICT"
          ? m.this_price_list_cannot_be_deleted_the_base()
          : toApiError(failure).message,
      )
    },
  })

  return (
    <FocusModal open onOpenChange={(next) => (next ? undefined : onClose())}>
      <FocusModalContent>
        <FocusModalHeader>
          <FocusModalTitle>{m.delete_price_list()}</FocusModalTitle>
        </FocusModalHeader>
        <FocusModalBody>
          <FocusModalDescription>
            {m.this_permanently_deletes_variant_prices_on_this_list({ name: list.name })}
          </FocusModalDescription>
          {error ? (
            <Alert variant="error" className="mt-3">
              {error}
            </Alert>
          ) : null}
        </FocusModalBody>
        <FocusModalFooter>
          <FocusModalClose asChild>
            <Button type="button" variant="secondary" disabled={remove.isPending}>
              {m.cancel()}
            </Button>
          </FocusModalClose>
          <Button
            type="button"
            variant="danger"
            isLoading={remove.isPending}
            onClick={() => remove.mutate()}
          >
            <Trash2 aria-hidden />
            {m.delete()}
          </Button>
        </FocusModalFooter>
      </FocusModalContent>
    </FocusModal>
  )
}
