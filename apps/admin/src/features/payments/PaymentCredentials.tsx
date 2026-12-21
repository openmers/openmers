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
import { findHandler, type HandlerDef } from "./paymentHandlers"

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
      toast.success(`${credential.label} saved`)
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
        <Badge size="2xsmall" color={isSet ? "green" : "orange"}>
          {isSet ? "Saved" : "Missing"}
        </Badge>
      </div>
      <div className="flex gap-2">
        <Input
          id={id}
          type="password"
          autoComplete="off"
          value={value}
          disabled={disabled}
          placeholder={isSet ? "Enter a new value to replace it" : ""}
          onChange={(event) => setValue(event.target.value)}
        />
        <Button
          type="submit"
          variant="secondary"
          aria-label={`Save ${credential.label.toLowerCase()}`}
          disabled={disabled || value.trim() === ""}
          isLoading={save.isPending}
        >
          Save
        </Button>
      </div>
      {credential.hint ? <Hint>{credential.hint}</Hint> : null}
      {save.error ? <Hint variant="error">{toApiError(save.error).message}</Hint> : null}
    </form>
  )
}

/** Provider keys and the address its payment events go to; nothing for manual methods. */
export function PaymentCredentials({
  handlerCode,
  methodCode,
}: {
  handlerCode: string
  methodCode: string
}) {
  const def = findHandler(handlerCode)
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
        <Heading level="h2">{def.label} keys</Heading>
        <Text size="small" className="text-muted-foreground">
          Stored encrypted and shared by every channel. A saved key is never shown again.
        </Text>
      </div>
      {query.error ? <Alert variant="error">{toApiError(query.error).message}</Alert> : null}
      {data && !data.vaultReady ? (
        <Alert variant="warning">
          Keys cannot be stored: OPENMERS_KEK is not set on the server.
        </Alert>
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
            Webhook address
          </Text>
          <Text size="small" className="break-all">
            {`${window.location.origin}/hooks/payments/${methodCode}`}
          </Text>
          <Hint>
            {`Add it in your ${def.label} account so payments and refunds arrive here.`}
            {def.webhookEvents.length > 0 ? ` Events: ${def.webhookEvents.join(", ")}.` : ""}
          </Hint>
        </div>
      ) : null}
    </Container>
  )
}
