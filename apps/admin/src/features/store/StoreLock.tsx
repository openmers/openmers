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
      toast.success(next.closed ? "The store is closed to visitors" : "The store is open")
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
          <Heading level="h2">Close the store</Heading>
          <div className="flex items-center gap-2">
            <Switch id="store-closed" checked={closed} onCheckedChange={setClosed} />
            <Label htmlFor="store-closed">Closed to visitors</Label>
          </div>
          <Hint>
            For the time before you open, or while you work on the shop. Order pages your customers
            already have a link to keep working.
          </Hint>
          {closed ? (
            <>
              <div className="flex flex-col gap-1">
                <Label htmlFor="store-closed-message">Message (optional)</Label>
                <Textarea
                  id="store-closed-message"
                  rows={3}
                  maxLength={500}
                  placeholder="We open on Monday."
                  value={message}
                  onChange={(event) => setMessage(event.target.value)}
                />
              </div>
              <div className="flex flex-col gap-1">
                <Label htmlFor="store-closed-password">Password for early visitors</Label>
                <Input
                  id="store-closed-password"
                  autoComplete="off"
                  minLength={4}
                  maxLength={100}
                  placeholder={saved.hasPassword ? "Saved. Type to change it." : "None"}
                  value={password ?? ""}
                  onChange={(event) => setPassword(event.target.value || null)}
                />
                <Hint>
                  Whoever knows it sees the shop for 30 days. Without one nobody gets in. A new
                  password shuts everybody out again.
                </Hint>
                {saved.hasPassword ? (
                  <Button
                    type="button"
                    size="small"
                    variant="secondary"
                    className="self-start"
                    disabled={password === ""}
                    onClick={() => setPassword("")}
                  >
                    {password === "" ? "Removed when you save" : "Remove the password"}
                  </Button>
                ) : null}
              </div>
            </>
          ) : null}
          {canSave ? (
            <Button type="submit" size="small" className="self-end" isLoading={save.isPending}>
              Save
            </Button>
          ) : null}
        </fieldset>
      </form>
    </Container>
  )
}
