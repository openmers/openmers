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
import { RpcError, rpc } from "../../lib/api"
import { apiErrorCode, toApiError } from "../../lib/apiError"
import { serverText } from "../../lib/serverText"
import { m } from "../../paraglide/messages.js"
import type { FacetValueDetail } from "./facetsForm"

/** Confirms and deletes one value; the API's 409 means a product or variant still uses it. */
export function FacetValueDelete({
  facetCode,
  value,
  onDeleted,
}: {
  facetCode: string
  value: FacetValueDetail
  onDeleted: () => void
}) {
  const [open, setOpen] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const queryClient = useQueryClient()
  const remove = useMutation({
    mutationFn: () => rpc.admin.facets.values.delete({ facetCode, code: value.code }),
    onSuccess: () => {
      toast.success(m.facet_value_deleted())
      onDeleted()
      void queryClient.invalidateQueries({
        queryKey: rpc.admin.facets.get.key({ input: { code: facetCode } }),
      })
    },
    onError: (failure) => {
      // A 409 carries the server's reason (products, variants or rule collections); the fixed text is the fallback.
      const reason = failure instanceof RpcError ? serverText(failure.message) : ""
      setError(
        apiErrorCode(failure) === "CONFLICT"
          ? reason || m.this_value_is_used_by_products_or_variants()
          : toApiError(failure).message,
      )
    },
  })

  return (
    <>
      <Button
        type="button"
        variant="danger"
        onClick={() => {
          setError(null)
          setOpen(true)
        }}
      >
        <Trash2 aria-hidden />
        {m.delete()}
      </Button>
      <FocusModal open={open} onOpenChange={setOpen}>
        <FocusModalContent>
          <FocusModalHeader>
            <FocusModalTitle>{m.delete_facet_value()}</FocusModalTitle>
          </FocusModalHeader>
          <FocusModalBody>
            <FocusModalDescription>
              {m.this_permanently_deletes_the_value_a_value_still({ code: value.code })}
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
    </>
  )
}
