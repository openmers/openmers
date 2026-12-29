import { Alert, Button, Container, Hint, Input, Label } from "@openmers/ui"
import { useMutation, useQueryClient } from "@tanstack/react-query"
import type { FormEvent } from "react"
import { SettingsSection } from "../../components/SettingsPage"
import { rpc } from "../../lib/api"
import { toApiError } from "../../lib/apiError"
import { m } from "../../paraglide/messages.js"

/** Address and key of the shop owner's WhatsApp server; the phone is linked right after. */
export function ConnectForm() {
  const queryClient = useQueryClient()
  const connect = useMutation({
    mutationFn: (input: { url: string; key: string }) => rpc.admin.whatsapp.connect(input),
    onSuccess: () => queryClient.invalidateQueries(),
  })
  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const form = new FormData(event.currentTarget)
    connect.mutate({ url: String(form.get("url")), key: String(form.get("key")) })
  }
  return (
    <SettingsSection
      title={m.wa_connect_title()}
      hint={
        <>
          {m.wa_connect_hint()}{" "}
          <a
            href="https://docs.openmers.com/settings/whatsapp"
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
          <div className="flex flex-col gap-1">
            <Label htmlFor="whatsapp-url">{m.wa_url()}</Label>
            <Input
              id="whatsapp-url"
              name="url"
              type="url"
              autoComplete="off"
              required
              maxLength={300}
              placeholder="https://whatsapp.example.com"
            />
            <Hint>{m.wa_url_hint()}</Hint>
          </div>
          <div className="flex flex-col gap-1">
            <Label htmlFor="whatsapp-key">{m.wa_key()}</Label>
            <Input
              id="whatsapp-key"
              name="key"
              type="password"
              required
              maxLength={500}
              autoComplete="new-password"
            />
            <Hint>{m.wa_key_hint()}</Hint>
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
