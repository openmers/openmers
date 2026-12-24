import {
  Alert,
  Button,
  FocusModal,
  FocusModalBody,
  FocusModalClose,
  FocusModalContent,
  FocusModalFooter,
  FocusModalHeader,
  FocusModalTitle,
  toast,
} from "@openmers/ui"
import { useMutation, useQueryClient } from "@tanstack/react-query"
import { type FormEvent, useState } from "react"
import { rpc } from "../../lib/api"
import { toApiError } from "../../lib/apiError"
import { m } from "../../paraglide/messages.js"
import { FieldDefinitionForm } from "./FieldDefinitionForm"
import { emptyField, toFieldCreate, toFieldForm, toFieldPatch } from "./fieldForm"
import type { FieldDefinition, FieldEntity } from "./fieldTypes"

type Props = { entity: FieldEntity; field?: FieldDefinition; onClose: () => void }

export function FieldDefinitionDialog({ open, ...props }: Props & { open: boolean }) {
  return (
    <FocusModal open={open} onOpenChange={(next) => !next && props.onClose()}>
      {open ? <DialogForm {...props} /> : null}
    </FocusModal>
  )
}

function DialogForm({ entity, field, onClose }: Props) {
  const queryClient = useQueryClient()
  const [form, setForm] = useState(() => (field ? toFieldForm(field) : emptyField))
  const save = useMutation({
    mutationFn: () =>
      field
        ? rpc.admin.fieldDefinitions.update({ id: field.id, patch: toFieldPatch(form) })
        : rpc.admin.fieldDefinitions.create(toFieldCreate(entity, form)),
    onSuccess: () => {
      toast.success(field ? m.custom_field_saved() : m.custom_field_added())
      void queryClient.invalidateQueries({ queryKey: rpc.admin.fieldDefinitions.key() })
      onClose()
    },
  })

  function submit(event: FormEvent) {
    event.preventDefault()
    save.mutate()
  }

  return (
    <FocusModalContent>
      <form onSubmit={submit}>
        <FocusModalHeader>
          <FocusModalTitle>
            {field ? m.edit_2({ name: field.name }) : m.new_custom_field()}
          </FocusModalTitle>
        </FocusModalHeader>
        <FocusModalBody className="flex flex-col gap-4">
          {save.error ? <Alert variant="error">{toApiError(save.error).message}</Alert> : null}
          <FieldDefinitionForm
            entity={entity}
            form={form}
            created={field !== undefined}
            onChange={setForm}
          />
        </FocusModalBody>
        <FocusModalFooter>
          <FocusModalClose asChild>
            <Button type="button" variant="secondary" disabled={save.isPending}>
              {m.cancel()}
            </Button>
          </FocusModalClose>
          <Button type="submit" isLoading={save.isPending} disabled={form.name.trim() === ""}>
            {m.save()}
          </Button>
        </FocusModalFooter>
      </form>
    </FocusModalContent>
  )
}
