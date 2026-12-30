import { Alert, Button, Container, Hint, Input, Label } from "@openmers/ui"
import { useMutation, useQueryClient } from "@tanstack/react-query"
import type { FormEvent } from "react"
import { SettingsSection } from "../../components/SettingsPage"
import { rpc } from "../../lib/api"
import { toApiError } from "../../lib/apiError"
import { m } from "../../paraglide/messages.js"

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
    <SettingsSection
      title={m.tg_connect_title()}
      hint={
        <>
          {m.tg_connect_hint()}{" "}
          <a
            href="https://docs.openmers.com/settings/telegram"
            target="_blank"
            rel="noreferrer"
            className="underline underline-offset-4"
          >
            {m.wa_how()}
          </a>
        </>
      }
    >
      <Container>
        <form onSubmit={submit} className="flex flex-col gap-4">
          <ol className="flex list-decimal flex-col gap-1 ps-5 text-sm">
            <li>
              {m.tg_step_open()}{" "}
              <a
                href="https://t.me/BotFather"
                target="_blank"
                rel="noreferrer"
                className="underline underline-offset-4"
              >
                @BotFather
              </a>
            </li>
            <li>{m.tg_step_new()}</li>
            <li>{m.tg_step_copy()}</li>
          </ol>
          <div className="flex flex-col gap-1">
            <Label htmlFor="telegram-token">{m.tg_token()}</Label>
            <Input
              id="telegram-token"
              name="token"
              type="password"
              autoComplete="new-password"
              required
              maxLength={200}
            />
            <Hint>{m.tg_token_hint()}</Hint>
          </div>
          {connect.error ? (
            <Alert variant="error">{toApiError(connect.error).message}</Alert>
          ) : null}
          <Button type="submit" className="self-end" isLoading={connect.isPending}>
            {m.wa_connect()}
          </Button>
        </form>
      </Container>
    </SettingsSection>
  )
}
