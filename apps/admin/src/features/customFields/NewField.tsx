import { Alert, Button, toast } from "@openmers/ui"
import { Plus } from "@openmers/ui/icons"
import { useMutation, useQueryClient } from "@tanstack/react-query"
import { useState } from "react"
import { FormSheet } from "../../components/FormSheet"
import { rpc } from "../../lib/api"
import { toApiError } from "../../lib/apiError"
import { usePermissions } from "../../lib/permissions"
import { m } from "../../paraglide/messages.js"
import { FieldDefinitionForm } from "./FieldDefinitionForm"
import { emptyField, isComplete, toFieldCreate } from "./fieldForm"
import type { FieldEntity } from "./fieldTypes"

/** The button that adds a field to a kind of record; its form comes up over the page. */
export function NewField({ entity, name }: { entity: FieldEntity; name: string }) {
  const queryClient = useQueryClient()
  const canWrite = usePermissions().can("settings:write")
  const [open, setOpen] = useState(false)
  const [form, setForm] = useState(emptyField)
  const add = useMutation({
    mutationFn: () => rpc.admin.fieldDefinitions.create(toFieldCreate(entity, form)),
    onSuccess: async () => {
      await queryClient.invalidateQueries({ queryKey: rpc.admin.fieldDefinitions.key() })
      toast.success(m.custom_field_added())
      setOpen(false)
    },
  })
  if (!canWrite) return null
  return (
    <>
      <Button
        type="button"
        size="small"
        variant="secondary"
        className="self-start"
        onClick={() => {
          setForm(emptyField)
          add.reset()
          setOpen(true)
        }}
      >
        <Plus aria-hidden />
        {m.new_field()}
      </Button>
      <FormSheet
        open={open}
        title={m.field_title_add({ name })}
        dirty={JSON.stringify(form) !== JSON.stringify(emptyField)}
        canSave={isComplete(form)}
        isPending={add.isPending}
        onSave={() => add.mutate()}
        onClose={() => setOpen(false)}
      >
        {add.error ? <Alert variant="error">{toApiError(add.error).message}</Alert> : null}
        <FieldDefinitionForm entity={entity} form={form} created={false} onChange={setForm} />
      </FormSheet>
    </>
  )
}
