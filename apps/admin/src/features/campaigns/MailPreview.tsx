import {
  Alert,
  Button,
  FocusModal,
  FocusModalBody,
  FocusModalContent,
  FocusModalDescription,
  FocusModalHeader,
  FocusModalTitle,
  Skeleton,
} from "@openmers/ui"
import { useQuery } from "@tanstack/react-query"
import { useState } from "react"
import { rpc } from "../../lib/api"
import { toApiError } from "../../lib/apiError"

/** The mail as it would arrive, with the shop's logo and address around it. */
export function MailPreview({ subject, body }: { subject: string; body: string }) {
  const [open, setOpen] = useState(false)
  const mail = useQuery({
    ...rpc.admin.campaigns.render.queryOptions({ input: { body } }),
    enabled: open,
  })
  return (
    <>
      <Button
        type="button"
        variant="secondary"
        disabled={!body.trim()}
        onClick={() => setOpen(true)}
      >
        Preview
      </Button>
      <FocusModal open={open} onOpenChange={setOpen}>
        <FocusModalContent>
          <FocusModalHeader>
            <FocusModalTitle>{subject.trim() || "No subject yet"}</FocusModalTitle>
          </FocusModalHeader>
          <FocusModalBody className="flex flex-col gap-3">
            <FocusModalDescription>
              Each customer also gets their own unsubscribe link at the end.
            </FocusModalDescription>
            {mail.error ? (
              <Alert variant="error">{toApiError(mail.error).message}</Alert>
            ) : mail.data ? (
              <iframe
                title="E-mail preview"
                sandbox=""
                srcDoc={mail.data.html}
                className="min-h-96 w-full flex-1 rounded-lg border bg-white"
              />
            ) : (
              <Skeleton className="h-96 w-full" />
            )}
          </FocusModalBody>
        </FocusModalContent>
      </FocusModal>
    </>
  )
}
