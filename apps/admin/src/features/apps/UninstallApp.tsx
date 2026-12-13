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
import { type AppListItem, serverErrorMessage } from "./appsForm"

/** Confirms uninstalling an app; its token stops working immediately. */
export function UninstallApp({ app }: { app: AppListItem }) {
  const queryClient = useQueryClient()
  const [open, setOpen] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const uninstall = useMutation({
    mutationFn: () => rpc.admin.apps.uninstall({ id: app.id }),
    onSuccess: () => {
      toast.success("App uninstalled")
      setOpen(false)
      void queryClient.invalidateQueries({ queryKey: rpc.admin.apps.key() })
    },
    onError: (failure) => setError(serverErrorMessage(failure)),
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
        Uninstall
      </Button>
      <FocusModal open={open} onOpenChange={setOpen}>
        <FocusModalContent>
          <FocusModalHeader>
            <FocusModalTitle>Uninstall app</FocusModalTitle>
          </FocusModalHeader>
          <FocusModalBody>
            <FocusModalDescription>
              Uninstalling {app.name} stops its token and webhooks for good; this cannot be undone.
            </FocusModalDescription>
            {error ? (
              <Alert variant="error" className="mt-3">
                {error}
              </Alert>
            ) : null}
          </FocusModalBody>
          <FocusModalFooter>
            <FocusModalClose asChild>
              <Button type="button" variant="secondary" disabled={uninstall.isPending}>
                Cancel
              </Button>
            </FocusModalClose>
            <Button
              type="button"
              variant="danger"
              isLoading={uninstall.isPending}
              onClick={() => uninstall.mutate()}
            >
              Uninstall app
            </Button>
          </FocusModalFooter>
        </FocusModalContent>
      </FocusModal>
    </>
  )
}
