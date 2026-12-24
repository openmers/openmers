import { Button, Hint, Label, Textarea, toast } from "@openmers/ui"
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query"
import { type FormEvent, useState } from "react"
import { rpc } from "../../lib/api"
import { toApiError } from "../../lib/apiError"
import { usePermissions } from "../../lib/permissions"

/** Who gets the shop's own mails (new order, return request…) besides the owners. */
export function StaffEmails() {
  const { data } = useQuery(rpc.admin.notifications.list.queryOptions())
  const saved = data?.staffEmails
  return saved ? <StaffForm key={saved.join()} saved={saved} /> : null
}

function StaffForm({ saved }: { saved: string[] }) {
  const queryClient = useQueryClient()
  const canWrite = usePermissions().can("settings:write")
  const [text, setText] = useState(saved.join("\n"))
  const emails = text.split(/[\s,;]+/).filter(Boolean)
  const save = useMutation({
    mutationFn: () => rpc.admin.notifications.settings.staff({ emails }),
    onSuccess: () => {
      toast.success("Staff addresses saved")
      void queryClient.invalidateQueries({ queryKey: rpc.admin.notifications.list.key() })
    },
    onError: (error) => toast.error(toApiError(error).message),
  })

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    save.mutate()
  }

  return (
    <form className="flex max-w-2xl flex-col gap-2" onSubmit={submit}>
      <Label htmlFor="staff-emails">Staff who get new order mails</Label>
      <Textarea
        id="staff-emails"
        rows={3}
        placeholder="orders@example.com"
        disabled={!canWrite}
        value={text}
        onChange={(event) => setText(event.target.value)}
      />
      <Hint>
        Up to 10 addresses, one per line. They also get cancelled order, return request, waiting
        transfer and low stock mails. The shop's owners always get them.
      </Hint>
      {canWrite ? (
        <Button type="submit" size="small" className="w-fit" isLoading={save.isPending}>
          Save addresses
        </Button>
      ) : null}
    </form>
  )
}
