import {
  Alert,
  Badge,
  Button,
  Container,
  Heading,
  Hint,
  Input,
  Label,
  Text,
  toast,
} from "@openmers/ui"
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query"
import { type FormEvent, useState } from "react"
import { rpc } from "../../lib/api"
import { toApiError } from "../../lib/apiError"
import { usePermissions } from "../../lib/permissions"
import { lower } from "../../lib/text"
import { m } from "../../paraglide/messages.js"
import type { HandlerDef } from "./paymentHandlers"

type Credential = NonNullable<HandlerDef["credentials"]>[number]

/** One write-only secret: the stored value is never shown, only replaced. */
function CredentialField({
  handlerCode,
  credential,
  isSet,
  disabled,
}: {
  handlerCode: string
  credential: Credential
  isSet: boolean
  disabled: boolean
}) {
  const queryClient = useQueryClient()
  const [value, setValue] = useState("")
  const save = useMutation({
    mutationFn: () =>
      rpc.admin.paymentCredentials.set({ handlerCode, name: credential.name, value }),
    onSuccess: () => {
      setValue("")
      toast.success(m.saved({ label: credential.label }))
      void queryClient.invalidateQueries({
        queryKey: rpc.admin.paymentCredentials.get.key({ input: { handlerCode } }),
      })
    },
  })
  const id = `credential-${credential.name}`

  function submit(event: FormEvent) {
    event.preventDefault()
    if (value.trim() !== "") save.mutate()
  }

  return (
    <form className="flex flex-col gap-1" onSubmit={submit}>
      <div className="flex items-center gap-2">
        <Label htmlFor={id}>{credential.label}</Label>
        <Badge color={isSet ? "green" : "orange"}>{isSet ? m.saved_2() : m.missing()}</Badge>
      </div>
      <div className="flex gap-2">
        <Input
          id={id}
          type="password"
          autoComplete="new-password"
          value={value}
          disabled={disabled}
          placeholder={isSet ? m.enter_a_new_value_to_replace_it() : ""}
          onChange={(event) => setValue(event.target.value)}
        />
        <Button
          type="submit"
          variant="secondary"
          aria-label={m.save_2({ label: lower(credential.label) })}
          disabled={disabled || value.trim() === ""}
          isLoading={save.isPending}
        >
          {m.save()}
        </Button>
      </div>
      {credential.hint ? <Hint>{credential.hint}</Hint> : null}
      {save.error ? <Hint variant="error">{toApiError(save.error).message}</Hint> : null}
    </form>
  )
}

/** Provider keys and the address its payment events go to; nothing for manual methods. */
export function PaymentCredentials({
  def,
  methodCode,
}: {
  def: HandlerDef | undefined
  methodCode: string
}) {
  const handlerCode = def?.code ?? ""
  const { can } = usePermissions()
  const query = useQuery({
    ...rpc.admin.paymentCredentials.get.queryOptions({ input: { handlerCode } }),
    enabled: Boolean(def?.credentials),
  })
  if (!def?.credentials) return null
  const { data } = query
  const canSave = can("settings:write") && data?.vaultReady === true
  return (
    <Container className="flex flex-col gap-4">
      <div className="flex flex-col gap-1">
        <Heading level="h2">{m.keys({ label: def.label })}</Heading>
        <Text size="small" className="text-muted-foreground">
          {m.stored_encrypted_and_shared_by_every_channel_a()}
        </Text>
      </div>
      {query.error ? <Alert variant="error">{toApiError(query.error).message}</Alert> : null}
      {data && !data.vaultReady ? (
        <Alert variant="warning">{m.keys_cannot_be_stored_openmers_kek_is_not()}</Alert>
      ) : null}
      {data
        ? def.credentials.map((credential) => (
            <CredentialField
              key={`${handlerCode}-${credential.name}`}
              handlerCode={handlerCode}
              credential={credential}
              isSet={data.fields.some((field) => field.name === credential.name && field.isSet)}
              disabled={!canSave}
            />
          ))
        : null}
      {def.webhookEvents ? (
        <div className="flex flex-col gap-1">
          <Text size="small" weight="plus">
            {m.webhook_address()}
          </Text>
          <Text size="small" className="break-all">
            {`${window.location.origin}/hooks/payments/${methodCode}`}
          </Text>
          <Hint>
            {m.add_it_in_your_account_so_payments_and({ label: def.label })}
            {def.webhookEvents.length > 0
              ? m.events({ webhookEvents: def.webhookEvents.join(", ") })
              : ""}
          </Hint>
        </div>
      ) : null}
    </Container>
  )
}
