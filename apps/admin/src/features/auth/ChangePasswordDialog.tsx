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
import { KeyRound } from "@openmers/ui/icons"
import { useMutation } from "@tanstack/react-query"
import type { FormEvent } from "react"
import { rpc } from "../../lib/api"
import { toApiError } from "../../lib/apiError"
import { m } from "../../paraglide/messages.js"

const PASSWORD_LENGTH = m.use_8_to_128_characters_for_the_new()
const WRONG_CURRENT = m.the_current_password_is_incorrect()

/** Changes the signed-in admin's own password; the API ends every other session of the admin. */
export function ChangePasswordDialog({
  open,
  onOpenChange,
}: {
  open: boolean
  onOpenChange: (open: boolean) => void
}) {
  const change = useMutation({
    mutationFn: async (input: { currentPassword: string; newPassword: string }) => {
      // Same limits as the API's `adminPasswordSchema`; checked here so the message is specific.
      if (input.newPassword.length < 8 || input.newPassword.length > 128) {
        throw new Error(PASSWORD_LENGTH)
      }
      try {
        await rpc.admin.auth.changePassword(input)
      } catch (error) {
        throw toApiError(error).code === "INVALID_INPUT" ? new Error(WRONG_CURRENT) : error
      }
    },
    onSuccess: () => {
      toast.success(m.password_changed_other_sessions_were_signed_out())
      onOpenChange(false)
    },
  })

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const data = new FormData(event.currentTarget)
    change.mutate({
      currentPassword: String(data.get("currentPassword") ?? ""),
      newPassword: String(data.get("newPassword") ?? ""),
    })
  }

  const error = change.error
    ? [PASSWORD_LENGTH, WRONG_CURRENT].some((text) => text === change.error?.message)
      ? change.error.message
      : toApiError(change.error).message
    : undefined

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
            <FocusModalTitle>{m.change_password()}</FocusModalTitle>
          </FocusModalHeader>
          <FocusModalBody className="flex flex-col gap-3">
            <FocusModalDescription>
              {m.your_other_sessions_are_signed_out_after_the()}
            </FocusModalDescription>
            {error ? (
              <Alert variant="error" role="alert">
                {error}
              </Alert>
            ) : null}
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
              <Label htmlFor="new-password">{m.new_password()}</Label>
              <Input
                id="new-password"
                name="newPassword"
                type="password"
                autoComplete="new-password"
                maxLength={128}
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
              <KeyRound aria-hidden />
              {m.change_password()}
            </Button>
          </FocusModalFooter>
        </form>
      </FocusModalContent>
    </FocusModal>
  )
}
