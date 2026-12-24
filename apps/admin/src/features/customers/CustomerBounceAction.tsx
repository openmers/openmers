import {
  Alert,
  Badge,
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
import { usePermissions } from "../../lib/permissions"
import { m } from "../../paraglide/messages.js"

/**
 * Shows a hard-bounced address and offers to clear the mark. Clearing only lets delivery try the
 * address again; a previous opt-out stays in the consent log. The API enforces `customers:write`.
 */
export function CustomerBounceAction({
  id,
  emailBouncedAt,
}: {
  id: string
  emailBouncedAt: number | null
}) {
  const [open, setOpen] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const queryClient = useQueryClient()
  const { can } = usePermissions()

  const mutation = useMutation({
    mutationFn: () => rpc.admin.customers.clearBounce({ id }),
    onSuccess: () => {
      toast.success(m.bounce_mark_cleared())
      void queryClient.invalidateQueries({
        queryKey: rpc.admin.customers.get.key({ input: { id } }),
      })
      void queryClient.invalidateQueries({ queryKey: rpc.admin.customers.list.key() })
      setOpen(false)
    },
    onError: (failure) => setError(toApiError(failure).message),
  })

  if (emailBouncedAt === null) return null

  return (
    <>
      <Badge color="orange">{m.mail_bounced()}</Badge>
      {can("customers:write") ? (
        <Button
          type="button"
          size="small"
          variant="secondary"
          onClick={() => {
            setError(null)
            setOpen(true)
          }}
        >
          {m.clear_bounce_mark()}
        </Button>
      ) : null}
      <FocusModal open={open} onOpenChange={setOpen}>
        <FocusModalContent>
          <FocusModalHeader>
            <FocusModalTitle>{m.clear_bounce_mark()}</FocusModalTitle>
          </FocusModalHeader>
          <FocusModalBody>
            <FocusModalDescription>
              {m.delivery_will_try_this_address_again_a_previous()}
            </FocusModalDescription>
            {error ? (
              <Alert variant="error" className="mt-3">
                {error}
              </Alert>
            ) : null}
          </FocusModalBody>
          <FocusModalFooter>
            <FocusModalClose asChild>
              <Button type="button" variant="secondary" disabled={mutation.isPending}>
                {m.cancel()}
              </Button>
            </FocusModalClose>
            <Button
              type="button"
              variant="primary"
              isLoading={mutation.isPending}
              onClick={() => mutation.mutate()}
            >
              {m.clear_bounce()}
            </Button>
          </FocusModalFooter>
        </FocusModalContent>
      </FocusModal>
    </>
  )
}
