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
import { customerWriteMessage } from "../../lib/apiError"
import { usePermissions } from "../../lib/permissions"
import { m } from "../../paraglide/messages.js"

/**
 * Disable / re-enable one customer account. Only `active <-> disabled`; the button label follows the
 * current state and disappears for an anonymized (or merged) row. The API enforces `customers:write`,
 * the permission check only hides the action.
 */
export function CustomerStateAction({ id, state }: { id: string; state: string }) {
  const [open, setOpen] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const queryClient = useQueryClient()
  const { can } = usePermissions()
  const disable = state === "active"

  const mutation = useMutation({
    mutationFn: () =>
      disable ? rpc.admin.customers.disable({ id }) : rpc.admin.customers.enable({ id }),
    onSuccess: () => {
      toast.success(disable ? m.customer_disabled() : m.customer_enabled())
      void queryClient.invalidateQueries({
        queryKey: rpc.admin.customers.get.key({ input: { id } }),
      })
      void queryClient.invalidateQueries({ queryKey: rpc.admin.customers.list.key() })
      setOpen(false)
    },
    onError: (failure) => setError(customerWriteMessage(failure)),
  })

  if (state === "anonymized") return null
  if (!can("customers:write")) return null

  const label = disable ? m.disable_account() : m.enable_account()
  const confirm = disable ? m.disable() : m.enable_2()

  return (
    <>
      <Button
        type="button"
        size="small"
        variant={disable ? "danger" : "primary"}
        onClick={() => {
          setError(null)
          setOpen(true)
        }}
      >
        {label}
      </Button>
      <FocusModal open={open} onOpenChange={setOpen}>
        <FocusModalContent>
          <FocusModalHeader>
            <FocusModalTitle>{label}</FocusModalTitle>
          </FocusModalHeader>
          <FocusModalBody>
            <FocusModalDescription>
              {disable
                ? m.the_customer_can_no_longer_sign_in_and()
                : m.the_customer_can_sign_in_and_shop_again()}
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
              variant={disable ? "danger" : "primary"}
              isLoading={mutation.isPending}
              onClick={() => mutation.mutate()}
            >
              {confirm}
            </Button>
          </FocusModalFooter>
        </FocusModalContent>
      </FocusModal>
    </>
  )
}
