import { Button, Hint, Input, Label, Text, toast } from "@openmers/ui"
import { useMutation } from "@tanstack/react-query"
import { type FormEvent, useState } from "react"
import { rpc } from "../../lib/api"
import { customerWriteMessage } from "../../lib/apiError"
import { formatDate } from "../../lib/format"
import { m } from "../../paraglide/messages.js"
import type { Contact } from "./CustomerContact"

/** Whether marketing mail may go out, and a way to record what the customer said elsewhere. */
export function CustomerMarketing({
  id,
  marketing,
  canWrite,
  onSaved,
}: {
  id: string
  marketing: Contact["marketing"]
  canWrite: boolean
  onSaved: () => Promise<unknown>
}) {
  const [open, setOpen] = useState(false)
  const granted = marketing?.granted ?? false
  const save = useMutation({
    mutationFn: async (input: { granted: boolean; reason: string }) => {
      await rpc.admin.customers.setMarketing({ id, ...input })
      await onSaved()
    },
    onSuccess: (_, input) => {
      toast.success(input.granted ? m.marketing_emails_allowed() : m.marketing_emails_stopped())
      setOpen(false)
    },
    onError: (error) => toast.error(customerWriteMessage(error)),
  })

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const reason = String(new FormData(event.currentTarget).get("reason") ?? "").trim()
    save.mutate({ granted: !granted, reason })
  }

  return (
    <div className="flex flex-col gap-2 border-t pt-3">
      <Text size="small">
        {granted ? m.gets_marketing_emails() : m.does_not_get_marketing_emails()}
        {marketing ? m.since({ createdAt: formatDate(marketing.createdAt) }) : ""}
      </Text>
      {canWrite && !open ? (
        <Button
          size="small"
          variant="secondary"
          className="self-start"
          onClick={() => setOpen(true)}
        >
          {granted ? m.stop_marketing_emails() : m.allow_marketing_emails()}
        </Button>
      ) : null}
      {open ? (
        <form onSubmit={submit} className="flex flex-col gap-2">
          <Label htmlFor="marketing-reason">
            {granted ? m.how_did_they_ask_to_stop() : m.how_did_they_agree()}
          </Label>
          <Input
            id="marketing-reason"
            name="reason"
            required
            minLength={3}
            maxLength={300}
            autoComplete="off"
            placeholder={m.e_g_signed_the_form_in_the_store()}
          />
          <Hint>
            {granted
              ? m.kept_as_a_record_of_their_request()
              : m.only_when_the_customer_really_agreed_this_is()}
          </Hint>
          <div className="flex gap-2">
            <Button type="submit" size="small" isLoading={save.isPending}>
              {m.save()}
            </Button>
            <Button
              type="button"
              size="small"
              variant="secondary"
              disabled={save.isPending}
              onClick={() => setOpen(false)}
            >
              {m.cancel()}
            </Button>
          </div>
        </form>
      ) : null}
    </div>
  )
}
