import { Alert, Button, Container, Hint, Input, Label } from "@openmers/ui"
import { useMutation, useQueryClient } from "@tanstack/react-query"
import type { FormEvent } from "react"
import { SettingsSection } from "../../components/SettingsPage"
import { rpc } from "../../lib/api"
import { toApiError } from "../../lib/apiError"
import { m } from "../../paraglide/messages.js"

/** The two ids stand on the first page Meta shows for WhatsApp; the two keys are secret. */
const FIELDS = [
  { name: "phoneId", label: m.wa_phone_id(), hint: m.wa_ids_hint(), secret: false },
  { name: "accountId", label: m.wa_account_id(), hint: m.wa_ids_hint(), secret: false },
  { name: "token", label: m.wa_token(), hint: m.wa_token_hint(), secret: true },
  { name: "appSecret", label: m.wa_app_secret(), hint: m.wa_app_secret_hint(), secret: true },
] as const

/** Ids and keys of the shop owner's Meta app. */
export function ConnectForm() {
  const queryClient = useQueryClient()
  const connect = useMutation({
    mutationFn: (input: Record<(typeof FIELDS)[number]["name"], string>) =>
      rpc.admin.whatsapp.connect(input),
    onSuccess: () => queryClient.invalidateQueries(),
  })
  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const form = new FormData(event.currentTarget)
    const read = (name: string) => String(form.get(name))
    connect.mutate({
      phoneId: read("phoneId"),
      accountId: read("accountId"),
      token: read("token"),
      appSecret: read("appSecret"),
    })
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
          {FIELDS.map(({ name, label, hint, secret }) => (
            <div key={name} className="flex flex-col gap-1">
              <Label htmlFor={`whatsapp-${name}`}>{label}</Label>
              <Input
                id={`whatsapp-${name}`}
                name={name}
                type={secret ? "password" : "text"}
                inputMode={secret ? undefined : "numeric"}
                autoComplete={secret ? "new-password" : "off"}
                required
                maxLength={secret ? 1000 : 40}
              />
              <Hint>{hint}</Hint>
            </div>
          ))}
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
