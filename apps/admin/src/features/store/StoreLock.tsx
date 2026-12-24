import {
  Alert,
  Button,
  Container,
  Heading,
  Hint,
  Input,
  Label,
  Skeleton,
  Switch,
  Textarea,
  toast,
} from "@openmers/ui"
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query"
import { type FormEvent, useState } from "react"
import { rpc } from "../../lib/api"
import { toApiError } from "../../lib/apiError"
import { usePermissions } from "../../lib/permissions"
import { m } from "../../paraglide/messages.js"

type Lock = { closed: boolean; message: string; hasPassword: boolean }

/** Closing the shop to visitors before the opening or during work on it. */
export function StoreLock() {
  const query = useQuery(rpc.admin.store.lock.get.queryOptions())
  if (query.error) return <Alert variant="error">{toApiError(query.error).message}</Alert>
  if (!query.data) return <Skeleton className="h-24 w-full" />
  return <LockForm key={JSON.stringify(query.data)} saved={query.data} />
}

function LockForm({ saved }: { saved: Lock }) {
  const queryClient = useQueryClient()
  const canSave = usePermissions().can("settings:write")
  const [closed, setClosed] = useState(saved.closed)
  const [message, setMessage] = useState(saved.message)
  // null keeps the saved password, which cannot be shown again
  const [password, setPassword] = useState<string | null>(null)
  const save = useMutation({
    mutationFn: () =>
      rpc.admin.store.lock.update({ closed, message, ...(password === null ? {} : { password }) }),
    onSuccess: (next) => {
      toast.success(next.closed ? m.the_store_is_closed_to_visitors() : m.the_store_is_open())
      setPassword(null)
      queryClient.setQueryData(rpc.admin.store.lock.get.queryOptions().queryKey, next)
    },
    onError: (error) => toast.error(toApiError(error).message),
  })

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    save.mutate()
  }

  return (
    <Container>
      <form onSubmit={submit}>
        <fieldset disabled={!canSave || save.isPending} className="flex max-w-lg flex-col gap-4">
          <Heading level="h2">{m.close_the_store()}</Heading>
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
          {canSave ? (
            <Button type="submit" size="small" className="self-end" isLoading={save.isPending}>
              {m.save()}
            </Button>
          ) : null}
        </fieldset>
      </form>
    </Container>
  )
}
