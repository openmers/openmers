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
import { rpc } from "../../lib/api"
import { apiErrorCode, toApiError } from "../../lib/apiError"
import { m } from "../../paraglide/messages.js"

/** Confirms and deletes an unassigned, non-system role. */
export function RoleDelete({ roleId }: { roleId: string }) {
  const [open, setOpen] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const navigate = useNavigate()
  const queryClient = useQueryClient()
  const remove = useMutation({
    mutationFn: () => rpc.admin.roles.delete({ publicId: roleId }),
    onSuccess: () => {
      toast.success(m.role_deleted())
      void queryClient.invalidateQueries({ queryKey: rpc.admin.roles.key() })
      void navigate({ to: "/settings/roles" })
    },
    onError: (failure) => {
      setError(
        apiErrorCode(failure) === "CONFLICT"
          ? m.this_role_is_assigned_to_admins_unassign_it()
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
            <FocusModalTitle>{m.delete_role()}</FocusModalTitle>
          </FocusModalHeader>
          <FocusModalBody>
            <FocusModalDescription>
              {m.this_permanently_deletes_the_role_and_its_permissions()}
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
