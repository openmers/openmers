import {
  Button,
  Prompt,
  PromptAction,
  PromptCancel,
  PromptContent,
  PromptDescription,
  PromptFooter,
  PromptHeader,
  PromptTitle,
  toast,
} from "@openmers/ui"
import { Trash2 } from "@openmers/ui/icons"
import { useMutation, useQueryClient } from "@tanstack/react-query"
import { useState } from "react"
import { rpc } from "../../lib/api"
import { toApiError } from "../../lib/apiError"
import { m } from "../../paraglide/messages.js"
import type { FieldDefinition } from "./fieldTypes"

export function FieldDefinitionDelete({
  field,
  onDeleted,
}: {
  field: FieldDefinition
  onDeleted: () => void
}) {
  const queryClient = useQueryClient()
  const [open, setOpen] = useState(false)
  const remove = useMutation({
    mutationFn: () => rpc.admin.fieldDefinitions.delete({ id: field.id }),
    onSuccess: () => {
      toast.success(m.custom_field_deleted())
      setOpen(false)
      onDeleted()
      void queryClient.invalidateQueries({ queryKey: rpc.admin.fieldDefinitions.key() })
    },
    onError: (error) => toast.error(toApiError(error).message),
  })
  return (
    <>
      <Button
        type="button"
        variant="danger"
        aria-label={m.delete_3({ name: field.name })}
        onClick={() => setOpen(true)}
      >
        <Trash2 aria-hidden />
        {m.delete()}
      </Button>
      <Prompt open={open} onOpenChange={setOpen}>
        <PromptContent>
          <PromptHeader>
            <PromptTitle>{m.delete_4({ name: field.name })}</PromptTitle>
            <PromptDescription>
              {m.it_disappears_from_every_record_and_from_the({ key: field.key })}
            </PromptDescription>
          </PromptHeader>
          <PromptFooter>
            <PromptCancel disabled={remove.isPending}>{m.cancel()}</PromptCancel>
            <PromptAction isLoading={remove.isPending} onClick={() => remove.mutate()}>
              {m.delete()}
            </PromptAction>
          </PromptFooter>
        </PromptContent>
      </Prompt>
    </>
  )
}
