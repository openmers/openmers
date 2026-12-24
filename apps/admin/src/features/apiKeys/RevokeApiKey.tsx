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
import { rpc } from "../../lib/api"
import { toApiError } from "../../lib/apiError"
import { m } from "../../paraglide/messages.js"
import type { ApiKeyListItem } from "./apiKeysForm"

/** Confirms revoking a key; revoking is permanent. */
export function RevokeApiKey({ apiKey }: { apiKey: ApiKeyListItem }) {
  const queryClient = useQueryClient()
  const [open, setOpen] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const revoke = useMutation({
    mutationFn: () => rpc.admin.apiKeys.revoke({ publicId: apiKey.publicId }),
    onSuccess: () => {
      toast.success(m.api_key_revoked())
      setOpen(false)
      void queryClient.invalidateQueries({ queryKey: rpc.admin.apiKeys.key() })
    },
    onError: (failure) => setError(toApiError(failure).message),
  })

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
        {m.revoke()}
      </Button>
      <FocusModal open={open} onOpenChange={setOpen}>
        <FocusModalContent>
          <FocusModalHeader>
            <FocusModalTitle>{m.revoke_api_key()}</FocusModalTitle>
          </FocusModalHeader>
          <FocusModalBody>
            <FocusModalDescription>
              {m.revoking_stops_it_for_good_this_cannot_be({ name: apiKey.name })}
            </FocusModalDescription>
            {error ? (
              <Alert variant="error" className="mt-3">
                {error}
              </Alert>
            ) : null}
          </FocusModalBody>
          <FocusModalFooter>
            <FocusModalClose asChild>
              <Button type="button" variant="secondary" disabled={revoke.isPending}>
                {m.cancel()}
              </Button>
            </FocusModalClose>
            <Button
              type="button"
              variant="danger"
              isLoading={revoke.isPending}
              onClick={() => revoke.mutate()}
            >
              {m.revoke_key()}
            </Button>
          </FocusModalFooter>
        </FocusModalContent>
      </FocusModal>
    </>
  )
}
