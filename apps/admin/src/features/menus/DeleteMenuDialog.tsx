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
import { toApiError } from "../../lib/apiError"
import { m } from "../../paraglide/messages.js"
import type { MenuListItem } from "./menuTypes"

/** Confirms and deletes a menu and all of its items, then returns to the list. */
export function DeleteMenuDialog({ menu }: { menu: Pick<MenuListItem, "handle" | "title"> }) {
  const [open, setOpen] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const queryClient = useQueryClient()
  const navigate = useNavigate()
  const remove = useMutation({
    mutationFn: () => rpc.admin.menus.delete({ handle: menu.handle }),
    onSuccess: () => {
      toast.success(m.menu_deleted())
      void queryClient.invalidateQueries({ queryKey: rpc.admin.menus.key() })
      void navigate({ to: "/settings/menus" })
    },
    onError: (failure) => setError(toApiError(failure).message),
  })

  return (
    <>
      <Button
        type="button"
        size="small"
        variant="danger"
        aria-label={m.delete_7({ handle: menu.handle })}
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
            <FocusModalTitle>{m.delete_menu()}</FocusModalTitle>
          </FocusModalHeader>
          <FocusModalBody>
            <FocusModalDescription>
              {m.this_permanently_deletes_and_all_of_its_items({
                title: menu.title || menu.handle,
              })}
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
