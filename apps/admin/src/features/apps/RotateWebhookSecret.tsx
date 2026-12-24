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
import { m } from "../../paraglide/messages.js"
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
        {m.new_webhook_secret()}
      </Button>
      <FocusModal open={open} onOpenChange={toggle}>
        <FocusModalContent>
          <FocusModalHeader>
            <FocusModalTitle>{m.new_webhook_secret()}</FocusModalTitle>
          </FocusModalHeader>
          <FocusModalBody className="flex flex-col gap-3">
            {result ? (
              <>
                <Alert variant="warning">{m.this_secret_is_shown_only_once_copy_it()}</Alert>
                <div className="flex flex-col gap-1">
                  <Label htmlFor="webhook-secret">{m.webhook_secret()}</Label>
                  <div className="flex items-center gap-2">
                    <Input id="webhook-secret" readOnly value={result.secret} />
                    <Copy content={result.secret} />
                  </div>
                </div>
                <FocusModalDescription>
                  {m.put_it_in_the_old_secret_stops_working({
                    name: app.name,
                    previousValidUntil: formatDate(result.previousValidUntil),
                  })}
                </FocusModalDescription>
              </>
            ) : (
              <FocusModalDescription>
                {m.uses_this_secret_to_check_that_events_come({ name: app.name })}
              </FocusModalDescription>
            )}
            {rotate.error ? (
              <Alert variant="error">{serverErrorMessage(rotate.error)}</Alert>
            ) : null}
          </FocusModalBody>
          <FocusModalFooter>
            {result ? (
              <Button type="button" onClick={() => toggle(false)}>
                {m.done()}
              </Button>
            ) : (
              <>
                <Button
                  type="button"
                  variant="secondary"
                  disabled={rotate.isPending}
                  onClick={() => toggle(false)}
                >
                  {m.cancel()}
                </Button>
                <Button type="button" isLoading={rotate.isPending} onClick={() => rotate.mutate()}>
                  {m.create_new_secret()}
                </Button>
              </>
            )}
          </FocusModalFooter>
        </FocusModalContent>
      </FocusModal>
    </>
  )
}
