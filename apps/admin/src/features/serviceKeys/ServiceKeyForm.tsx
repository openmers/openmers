import { Alert, Button, Input, Label, Text } from "@openmers/ui"
import { useMutation, useQueryClient } from "@tanstack/react-query"
import { type ReactNode, useId, useState } from "react"
import { rpc } from "../../lib/api"
import { m } from "../../paraglide/messages.js"
import { serverErrorMessage } from "../apps/appsForm"

/** Takes the value of one key and sends it straight to the server; it is never shown or kept here. */
export function ServiceKeyForm(props: {
  name: string
  /** What is asked for, when the name alone says too little. */
  label?: string | null
  hosts: readonly string[]
  saveLabel?: string
  disabled?: boolean
  onSaved: () => void
  children?: ReactNode
}) {
  const { name, label, hosts, saveLabel = m.save_key(), disabled, onSaved, children } = props
  const [value, setValue] = useState("")
  const inputId = useId()
  const queryClient = useQueryClient()
  const save = useMutation({
    mutationFn: () => rpc.admin.serviceKeys.save({ name, hosts: [...hosts], value }),
    onSuccess: () => {
      setValue("")
      void queryClient.invalidateQueries({ queryKey: rpc.admin.serviceKeys.list.key() })
      onSaved()
    },
  })
  return (
    <form
      className="flex flex-col gap-3"
      onSubmit={(event) => {
        event.preventDefault()
        save.mutate()
      }}
    >
      <div className="flex flex-col gap-1">
        <Label htmlFor={inputId}>{label ?? name}</Label>
        <Input
          id={inputId}
          type="password"
          autoComplete="new-password"
          value={value}
          onChange={(event) => setValue(event.target.value)}
        />
        <Text size="xsmall" className="text-muted-foreground">
          {m.stored_encrypted_the_agent_never_sees_it_and({ hosts: hosts.join(", ") })}
        </Text>
      </div>
      {save.error ? <Alert variant="error">{serverErrorMessage(save.error)}</Alert> : null}
      <div className="flex gap-2">
        <Button
          type="submit"
          size="small"
          isLoading={save.isPending}
          disabled={disabled || value.trim() === ""}
        >
          {saveLabel}
        </Button>
        {children}
      </div>
    </form>
  )
}
