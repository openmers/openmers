import { Button, Hint, Input, Label, Text, toast } from "@openmers/ui"
import { useMutation } from "@tanstack/react-query"
import { type FormEvent, useState } from "react"
import { rpc } from "../../lib/api"
import { customerWriteMessage } from "../../lib/apiError"
import { formatDate } from "../../lib/format"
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
      toast.success(input.granted ? "Marketing emails allowed" : "Marketing emails stopped")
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
        {granted ? "Gets marketing emails" : "Does not get marketing emails"}
        {marketing ? `, since ${formatDate(marketing.createdAt)}` : ""}
      </Text>
      {canWrite && !open ? (
        <Button
          size="small"
          variant="secondary"
          className="self-start"
          onClick={() => setOpen(true)}
        >
          {granted ? "Stop marketing emails" : "Allow marketing emails"}
        </Button>
      ) : null}
      {open ? (
        <form onSubmit={submit} className="flex flex-col gap-2">
          <Label htmlFor="marketing-reason">
            {granted ? "How did they ask to stop?" : "How did they agree?"}
          </Label>
          <Input
            id="marketing-reason"
            name="reason"
            required
            minLength={3}
            maxLength={300}
            autoComplete="off"
            placeholder="e.g. signed the form in the store"
          />
          <Hint>
            {granted
              ? "Kept as a record of their request."
              : "Only when the customer really agreed. This is kept as proof."}
          </Hint>
          <div className="flex gap-2">
            <Button type="submit" size="small" isLoading={save.isPending}>
              Save
            </Button>
            <Button
              type="button"
              size="small"
              variant="secondary"
              disabled={save.isPending}
              onClick={() => setOpen(false)}
            >
              Cancel
            </Button>
          </div>
        </form>
      ) : null}
    </div>
  )
}
