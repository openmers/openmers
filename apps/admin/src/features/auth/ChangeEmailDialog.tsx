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
import { Mail } from "@openmers/ui/icons"
import { useMutation, useQueryClient } from "@tanstack/react-query"
import type { FormEvent } from "react"
import { rpc } from "../../lib/api"
import { toApiError } from "../../lib/apiError"
import { meQuery } from "../../lib/session"
import { m } from "../../paraglide/messages.js"

const REFUSED: Partial<Record<string, string>> = {
  INVALID_INPUT: m.the_current_password_is_incorrect(),
  CONFLICT: m.another_admin_already_uses_this_e_mail_address(),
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
      toast.success(m.e_mail_changed_use_the_new_address_the())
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
            <FocusModalTitle>{m.change_e_mail()}</FocusModalTitle>
          </FocusModalHeader>
          <FocusModalBody className="flex flex-col gap-3">
            <FocusModalDescription>
              {m.you_sign_in_with_the_new_address_from()}
            </FocusModalDescription>
            {error ? (
              <Alert variant="error" role="alert">
                {error}
              </Alert>
            ) : null}
            {/* password first: a browser fills the field before it with the saved, old address */}
            <div className="flex flex-col gap-1">
              <Label htmlFor="current-password">{m.current_password()}</Label>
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
              <Label htmlFor="new-email">{m.new_e_mail()}</Label>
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
                {m.cancel()}
              </Button>
            </FocusModalClose>
            <Button type="submit" isLoading={change.isPending}>
              <Mail aria-hidden />
              {m.change_e_mail()}
            </Button>
          </FocusModalFooter>
        </form>
      </FocusModalContent>
    </FocusModal>
  )
}
