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
import { useNavigate } from "@tanstack/react-router"
import { useState } from "react"
import { RpcError, rpc } from "../../lib/api"
import { apiErrorCode, toApiError } from "../../lib/apiError"
import { serverText } from "../../lib/serverText"
import { m } from "../../paraglide/messages.js"

/** Confirms and deletes an unused facet; the API's 409 means products or variants still use it. */
export function FacetDelete({ code }: { code: string }) {
  const [open, setOpen] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const navigate = useNavigate()
  const queryClient = useQueryClient()
  const remove = useMutation({
    mutationFn: () => rpc.admin.facets.delete({ code }),
    onSuccess: () => {
      toast.success(m.facet_deleted())
      void queryClient.invalidateQueries({ queryKey: rpc.admin.facets.key() })
      void navigate({ to: "/settings/facets" })
    },
    onError: (failure) => {
      // A 409 carries the server's reason (products, variants or rule collections); the fixed text is the fallback.
      const reason = failure instanceof RpcError ? serverText(failure.message) : ""
      setError(
        apiErrorCode(failure) === "CONFLICT"
          ? reason || m.this_facet_is_used_by_products_or_variants()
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
            <FocusModalTitle>{m.delete_facet()}</FocusModalTitle>
          </FocusModalHeader>
          <FocusModalBody>
            <FocusModalDescription>
              {m.this_permanently_deletes_the_facet_and_its_values()}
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
