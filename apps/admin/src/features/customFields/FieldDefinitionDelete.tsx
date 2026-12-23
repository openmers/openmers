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
import { useMutation, useQueryClient } from "@tanstack/react-query"
import { useState } from "react"
import { rpc } from "../../lib/api"
import { toApiError } from "../../lib/apiError"
import type { FieldDefinition } from "./fieldTypes"

export function FieldDefinitionDelete({ field }: { field: FieldDefinition }) {
  const queryClient = useQueryClient()
  const [open, setOpen] = useState(false)
  const remove = useMutation({
    mutationFn: () => rpc.admin.fieldDefinitions.delete({ id: field.id }),
    onSuccess: () => {
      toast.success("Custom field deleted")
      setOpen(false)
      void queryClient.invalidateQueries({ queryKey: rpc.admin.fieldDefinitions.key() })
    },
    onError: (error) => toast.error(toApiError(error).message),
  })
  return (
    <>
      <Button
        size="small"
        variant="danger"
        aria-label={`Delete ${field.name}`}
        onClick={() => setOpen(true)}
      >
        Delete
      </Button>
      <Prompt open={open} onOpenChange={setOpen}>
        <PromptContent>
          <PromptHeader>
            <PromptTitle>Delete {field.name}?</PromptTitle>
            <PromptDescription>
              It disappears from every record and from the shop. What was filled in stays stored: a
              new field with the key {field.key} shows it again.
            </PromptDescription>
          </PromptHeader>
          <PromptFooter>
            <PromptCancel disabled={remove.isPending}>Cancel</PromptCancel>
            <PromptAction isLoading={remove.isPending} onClick={() => remove.mutate()}>
              Delete
            </PromptAction>
          </PromptFooter>
        </PromptContent>
      </Prompt>
    </>
  )
}
