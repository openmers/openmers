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
import { meQuery } from "../../lib/session"

const REFUSED: Partial<Record<string, string>> = {
  INVALID_INPUT: "The current password is incorrect.",
  CONFLICT: "Another admin already uses this e-mail address.",
}

/** Changes the signed-in admin's own sign-in address; the API sends a notice to the old one. */
export function ChangeEmailDialog({
  open,
  onOpenChange,
}: {
  open: boolean
  onOpenChange: (open: boolean) => void
}) {
  const queryClient = useQueryClient()
  const change = useMutation({
    mutationFn: (input: { currentPassword: string; email: string }) =>
      rpc.admin.auth.changeEmail(input),
    onSuccess: async () => {
      await queryClient.invalidateQueries({ queryKey: meQuery().queryKey })
      toast.success("E-mail changed; use the new address the next time you sign in")
      onOpenChange(false)
    },
  })

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const data = new FormData(event.currentTarget)
    change.mutate({
      currentPassword: String(data.get("currentPassword") ?? ""),
      email: String(data.get("email") ?? "").trim(),
    })
  }

  const failure = change.error ? toApiError(change.error) : undefined
  const error = failure && (REFUSED[failure.code] ?? failure.message)

  return (
    <FocusModal
      open={open}
      onOpenChange={(next) => {
        change.reset()
        onOpenChange(next)
      }}
    >
      <FocusModalContent>
        <form onSubmit={submit}>
          <FocusModalHeader>
            <FocusModalTitle>Change e-mail</FocusModalTitle>
          </FocusModalHeader>
          <FocusModalBody className="flex flex-col gap-3">
            <FocusModalDescription>
              You sign in with the new address from now on. A notice goes to the old one.
            </FocusModalDescription>
            {error ? (
              <Alert variant="error" role="alert">
                {error}
              </Alert>
            ) : null}
            {/* password first: a browser fills the field before it with the saved, old address */}
            <div className="flex flex-col gap-1">
              <Label htmlFor="current-password">Current password</Label>
              <Input
                id="current-password"
                name="currentPassword"
                type="password"
                autoComplete="current-password"
                maxLength={128}
                required
              />
            </div>
            <div className="flex flex-col gap-1">
              <Label htmlFor="new-email">New e-mail</Label>
              <Input
                id="new-email"
                name="email"
                type="email"
                autoComplete="off"
                maxLength={254}
                required
              />
            </div>
          </FocusModalBody>
          <FocusModalFooter>
            <FocusModalClose asChild>
              <Button type="button" variant="secondary" disabled={change.isPending}>
                Cancel
              </Button>
            </FocusModalClose>
            <Button type="submit" isLoading={change.isPending}>
              Change e-mail
            </Button>
          </FocusModalFooter>
        </form>
      </FocusModalContent>
    </FocusModal>
  )
}
