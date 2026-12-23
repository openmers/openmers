import {
  Alert,
  Button,
  Copy,
  FocusModal,
  FocusModalBody,
  FocusModalContent,
  FocusModalDescription,
  FocusModalFooter,
  FocusModalHeader,
  FocusModalTitle,
  Input,
  Label,
} from "@openmers/ui"
import { useMutation } from "@tanstack/react-query"
import { useState } from "react"
import { rpc } from "../../lib/api"
import { formatDate } from "../../lib/format"
import { type AppListItem, serverErrorMessage } from "./appsForm"

/** Gives an app a new webhook signing secret and shows it once. */
export function RotateWebhookSecret({ app }: { app: AppListItem }) {
  const [open, setOpen] = useState(false)
  const rotate = useMutation({
    mutationFn: () => rpc.admin.apps.rotateWebhookSecret({ id: app.id }),
  })
  const result = rotate.data

  function toggle(next: boolean) {
    // Closing forgets the secret; it is never readable again.
    rotate.reset()
    setOpen(next)
  }

  return (
    <>
      <Button type="button" size="small" variant="secondary" onClick={() => toggle(true)}>
        New webhook secret
      </Button>
      <FocusModal open={open} onOpenChange={toggle}>
        <FocusModalContent>
          <FocusModalHeader>
            <FocusModalTitle>New webhook secret</FocusModalTitle>
          </FocusModalHeader>
          <FocusModalBody className="flex flex-col gap-3">
            {result ? (
              <>
                <Alert variant="warning">This secret is shown only once. Copy it now.</Alert>
                <div className="flex flex-col gap-1">
                  <Label htmlFor="webhook-secret">Webhook secret</Label>
                  <div className="flex items-center gap-2">
                    <Input id="webhook-secret" readOnly value={result.secret} />
                    <Copy content={result.secret} />
                  </div>
                </div>
                <FocusModalDescription>
                  Put it in {app.name}. The old secret stops working on{" "}
                  {formatDate(result.previousValidUntil)}.
                </FocusModalDescription>
              </>
            ) : (
              <FocusModalDescription>
                {app.name} uses this secret to check that events come from your store. The old one
                keeps working for 24 hours, so you have time to replace it in the app.
              </FocusModalDescription>
            )}
            {rotate.error ? (
              <Alert variant="error">{serverErrorMessage(rotate.error)}</Alert>
            ) : null}
          </FocusModalBody>
          <FocusModalFooter>
            {result ? (
              <Button type="button" onClick={() => toggle(false)}>
                Done
              </Button>
            ) : (
              <>
                <Button
                  type="button"
                  variant="secondary"
                  disabled={rotate.isPending}
                  onClick={() => toggle(false)}
                >
                  Cancel
                </Button>
                <Button type="button" isLoading={rotate.isPending} onClick={() => rotate.mutate()}>
                  Create new secret
                </Button>
              </>
            )}
          </FocusModalFooter>
        </FocusModalContent>
      </FocusModal>
    </>
  )
}
