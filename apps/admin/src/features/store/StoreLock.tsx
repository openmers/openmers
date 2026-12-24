import { Button, Hint, Input, Label, Switch, Textarea, toast } from "@openmers/ui"
import { useMutation, useQueryClient } from "@tanstack/react-query"
import { useNavigate } from "@tanstack/react-router"
import { useState } from "react"
import { rpc } from "../../lib/api"
import { toApiError } from "../../lib/apiError"
import { m } from "../../paraglide/messages.js"
import { StoreSectionForm } from "./StoreSectionForm"

type Lock = { closed: boolean; message: string; hasPassword: boolean }

/** Closing the shop to visitors before the opening or during work on it. */
export function StoreLock({ saved }: { saved: Lock }) {
  const queryClient = useQueryClient()
  const navigate = useNavigate()
  const [closed, setClosed] = useState(saved.closed)
  const [message, setMessage] = useState(saved.message)
  // null keeps the saved password, which cannot be shown again
  const [password, setPassword] = useState<string | null>(null)
  const save = useMutation({
    mutationFn: () =>
      rpc.admin.store.lock.update({ closed, message, ...(password === null ? {} : { password }) }),
    onSuccess: (next) => {
      toast.success(next.closed ? m.the_store_is_closed_to_visitors() : m.the_store_is_open())
      queryClient.setQueryData(rpc.admin.store.lock.get.queryOptions().queryKey, next)
      void navigate({ to: "/settings/store", ignoreBlocker: true })
    },
    onError: (error) => toast.error(toApiError(error).message),
  })

  const dirty = closed !== saved.closed || message !== saved.message || password !== null

  return (
    <StoreSectionForm
      section="access"
      dirty={dirty}
      isPending={save.isPending}
      onSave={() => save.mutate()}
    >
      <div className="flex items-center gap-2">
        <Switch id="store-closed" checked={closed} onCheckedChange={setClosed} />
        <Label htmlFor="store-closed">{m.closed_to_visitors()}</Label>
      </div>
      <Hint>{m.for_the_time_before_you_open_or_while()}</Hint>
      {closed ? (
        <>
          <div className="flex flex-col gap-1">
            <Label htmlFor="store-closed-message">{m.message_optional()}</Label>
            <Textarea
              id="store-closed-message"
              rows={3}
              maxLength={500}
              placeholder={m.we_open_on_monday()}
              value={message}
              onChange={(event) => setMessage(event.target.value)}
            />
          </div>
          <div className="flex flex-col gap-1">
            <Label htmlFor="store-closed-password">{m.password_for_early_visitors()}</Label>
            <Input
              id="store-closed-password"
              autoComplete="off"
              minLength={4}
              maxLength={100}
              placeholder={saved.hasPassword ? m.saved_type_to_change_it() : m.none()}
              value={password ?? ""}
              onChange={(event) => setPassword(event.target.value || null)}
            />
            <Hint>{m.whoever_knows_it_sees_the_shop_for_30()}</Hint>
            {saved.hasPassword ? (
              <Button
                type="button"
                size="small"
                variant="secondary"
                className="self-start"
                disabled={password === ""}
                onClick={() => setPassword("")}
              >
                {password === "" ? m.removed_when_you_save() : m.remove_the_password()}
              </Button>
            ) : null}
          </div>
        </>
      ) : null}
    </StoreSectionForm>
  )
}
