import { Alert, Button, Code, Container, Hint, Input, Label } from "@openmers/ui"
import { useMutation, useQueryClient } from "@tanstack/react-query"
import type { FormEvent } from "react"
import { rpc } from "../../lib/api"
import { toApiError } from "../../lib/apiError"
import { m } from "../../paraglide/messages.js"
import { OpenInTelegram } from "./OpenInTelegram"

/** How a bot is made at Telegram, and the field for its key. */
export function ConnectForm() {
  const queryClient = useQueryClient()
  const connect = useMutation({
    mutationFn: (token: string) => rpc.admin.telegram.connect({ token }),
    onSuccess: () => queryClient.invalidateQueries(),
  })
  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    connect.mutate(String(new FormData(event.currentTarget).get("token")))
  }
  return (
    <Container>
      <form onSubmit={submit} className="flex flex-col gap-6">
        <div className="flex flex-col gap-6 sm:flex-row">
          <ol className="flex min-w-0 flex-1 list-decimal flex-col gap-3 ps-5 text-sm">
            <li>{m.tg_step_open()}</li>
            <li>
              {m.tg_step_new()} <Code>/newbot</Code>
            </li>
            <li>
              {m.tg_step_name()} <Code>{m.tg_name_example()}</Code>
            </li>
            <li>
              {m.tg_step_username()} <Code>mystoreorders_bot</Code>
            </li>
            <li>{m.tg_step_copy()}</li>
          </ol>
          <OpenInTelegram url="https://t.me/BotFather" label={m.tg_open_botfather()} />
        </div>
        <div className="flex flex-col gap-1">
          <Label htmlFor="telegram-token">{m.tg_token()}</Label>
          <Input
            id="telegram-token"
            name="token"
            type="password"
            autoComplete="new-password"
            placeholder="123456789:AAE…"
            required
            maxLength={200}
          />
          <Hint>{m.tg_token_hint()}</Hint>
        </div>
        {connect.error ? <Alert variant="error">{toApiError(connect.error).message}</Alert> : null}
        <Button type="submit" className="self-end" isLoading={connect.isPending}>
          {m.tg_continue()}
        </Button>
      </form>
    </Container>
  )
}
