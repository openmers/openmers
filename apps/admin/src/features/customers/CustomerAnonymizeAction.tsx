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
import { useMutation, useQueryClient } from "@tanstack/react-query"
import { useState } from "react"
import { RpcError, rpc } from "../../lib/api"
import { customerWriteMessage } from "../../lib/apiError"
import { usePermissions } from "../../lib/permissions"

function anonymizeErrorMessage(error: unknown): string {
  if (error instanceof RpcError && error.code === "LEGAL_HOLD") {
    return "Customer is under legal hold"
  }
  if (error instanceof RpcError && error.code === "ANONYMIZE_BLOCKED") {
    return "Customer has open orders, open returns or a payment in progress; try again once they are closed"
  }
  return customerWriteMessage(error)
}

/** Irreversible GDPR anonymization button and confirmation dialog. */
export function CustomerAnonymizeAction({ id, state = "active" }: { id: string; state?: string }) {
  const [open, setOpen] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const queryClient = useQueryClient()
  const { can } = usePermissions()
  const anonymize = useMutation({
    mutationFn: () => rpc.admin.customers.anonymize({ id }),
    onSuccess: () => {
      toast.success("Customer anonymized")
      void queryClient.invalidateQueries({
        queryKey: rpc.admin.customers.get.key({ input: { id } }),
      })
      void queryClient.invalidateQueries({ queryKey: rpc.admin.customers.list.key() })
      setOpen(false)
    },
    onError: (failure) => setError(anonymizeErrorMessage(failure)),
  })

  if (!can("customers:write")) return null
  if (state !== "active" && state !== "disabled") return null

  return (
    <>
      <Button
        type="button"
        size="small"
        variant="danger"
        onClick={() => {
          setError(null)
          setOpen(true)
        }}
      >
        Anonymize customer
      </Button>
      <FocusModal open={open} onOpenChange={setOpen}>
        <FocusModalContent>
          <FocusModalHeader>
            <FocusModalTitle>Anonymize customer</FocusModalTitle>
          </FocusModalHeader>
          <FocusModalBody>
            <FocusModalDescription>
              This permanently erases the customer's personal data and cannot be undone. Orders,
              payments and documents are kept.
            </FocusModalDescription>
            {error ? (
              <Alert variant="error" className="mt-3">
                {error}
              </Alert>
            ) : null}
          </FocusModalBody>
          <FocusModalFooter>
            <FocusModalClose asChild>
              <Button type="button" variant="secondary" disabled={anonymize.isPending}>
                Cancel
              </Button>
            </FocusModalClose>
            <Button
              type="button"
              variant="danger"
              isLoading={anonymize.isPending}
              onClick={() => anonymize.mutate()}
            >
              Anonymize
            </Button>
          </FocusModalFooter>
        </FocusModalContent>
      </FocusModal>
    </>
  )
}
