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
  Hint,
  Input,
  Label,
  toast,
} from "@openmers/ui"
import { useMutation, useQueryClient } from "@tanstack/react-query"
import { useNavigate } from "@tanstack/react-router"
import { useState } from "react"
import { rpc } from "../../lib/api"
import { toApiError } from "../../lib/apiError"
import { m } from "../../paraglide/messages.js"
import { MENU_HANDLE_RE, MENU_MAX_TITLE_LENGTH } from "./menuTypes"

/** Creates an empty menu for the active channel, then opens its editor. */
export function CreateMenuDialog({
  open,
  onOpenChange,
}: {
  open: boolean
  onOpenChange: (next: boolean) => void
}) {
  const navigate = useNavigate()
  const queryClient = useQueryClient()
  const [handle, setHandle] = useState("")
  const [title, setTitle] = useState("")
  const [error, setError] = useState<string | null>(null)

  const create = useMutation({
    mutationFn: () =>
      rpc.admin.menus.set({ handle: handle.trim(), title: title.trim(), items: [] }),
    onSuccess: (result) => {
      toast.success(m.menu_created())
      void queryClient.invalidateQueries({ queryKey: rpc.admin.menus.key() })
      onOpenChange(false)
      setHandle("")
      setTitle("")
      void navigate({ to: "/settings/menus/$handle", params: { handle: result.handle } })
    },
    onError: (failure) => setError(toApiError(failure).message),
  })

  return (
    <FocusModal open={open} onOpenChange={onOpenChange}>
      {" "}
      <FocusModalContent>
        <FocusModalHeader>
          <FocusModalTitle>{m.new_menu()}</FocusModalTitle>
        </FocusModalHeader>
        <FocusModalBody>
          <FocusModalDescription>{m.the_theme_shows_the_menu_main_in_the()}</FocusModalDescription>
          <div className="mt-3 flex flex-col gap-3">
            {error ? (
              <Alert id="menu-create-error" role="alert" variant="error">
                {error}
              </Alert>
            ) : null}
            <div className="flex flex-col gap-1">
              <Label htmlFor="menu-handle">{m.handle()}</Label>
              <Input
                id="menu-handle"
                value={handle}
                placeholder="main"
                maxLength={40}
                aria-invalid={error ? true : undefined}
                aria-describedby={error ? "menu-create-error" : undefined}
                onChange={(event) => setHandle(event.target.value)}
              />
              <Hint>{m.lowercase_letters_digits_and_hyphens_up_to_40()}</Hint>
            </div>
            <div className="flex flex-col gap-1">
              <Label htmlFor="menu-title">{m.title()}</Label>
              <Input
                id="menu-title"
                value={title}
                placeholder={m.main_menu()}
                maxLength={MENU_MAX_TITLE_LENGTH}
                aria-invalid={error ? true : undefined}
                aria-describedby={error ? "menu-create-error" : undefined}
                onChange={(event) => setTitle(event.target.value)}
              />
            </div>
          </div>
        </FocusModalBody>
        <FocusModalFooter>
          <FocusModalClose asChild>
            <Button type="button" variant="secondary" disabled={create.isPending}>
              {m.cancel()}
            </Button>
          </FocusModalClose>
          <Button
            type="button"
            isLoading={create.isPending}
            onClick={() => {
              setError(null)
              if (!MENU_HANDLE_RE.test(handle.trim())) {
                setError(m.handle_must_be_1_40_lowercase_letters_digits())
                return
              }
              if (title.trim() === "" || title.trim().length > MENU_MAX_TITLE_LENGTH) {
                setError(m.title_must_be_1_200_characters())
                return
              }
              create.mutate()
            }}
          >
            {m.create()}
          </Button>
        </FocusModalFooter>
      </FocusModalContent>
    </FocusModal>
  )
}
