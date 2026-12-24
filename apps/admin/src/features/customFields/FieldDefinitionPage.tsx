import { Alert, Skeleton, toast } from "@openmers/ui"
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query"
import { useNavigate } from "@tanstack/react-router"
import { useState } from "react"
import { SettingsForm } from "../../components/SettingsForm"
import { rpc } from "../../lib/api"
import { toApiError } from "../../lib/apiError"
import { usePermissions } from "../../lib/permissions"
import { m } from "../../paraglide/messages.js"
import { NotFound } from "../shell/NotFound"
import { FieldDefinitionDelete } from "./FieldDefinitionDelete"
import { FieldDefinitionForm } from "./FieldDefinitionForm"
import { emptyField, toFieldCreate, toFieldForm, toFieldPatch } from "./fieldForm"
import type { FieldDefinition, FieldEntity } from "./fieldTypes"

type Place = { entity: FieldEntity; closeTo: string; parent: string }

/** One field of a kind of record; `field` is an id or "new". */
export function FieldDefinitionPage({ field: opened, ...place }: Place & { field: string }) {
  const canWrite = usePermissions().can("settings:write")
  const query = useQuery(rpc.admin.fieldDefinitions.list.queryOptions({ input: {} }))
  if (query.error) return <Alert variant="error">{toApiError(query.error).message}</Alert>
  if (!query.data) return <Skeleton className="h-96 w-full" />
  const field = query.data.items.find(({ id, entity }) => id === opened && entity === place.entity)
  if (!field && !(opened === "new" && canWrite)) return <NotFound />
  return <FieldPageForm key={opened} field={field} canWrite={canWrite} {...place} />
}

function FieldPageForm({
  entity,
  field,
  canWrite,
  closeTo,
  parent,
}: Place & { field?: FieldDefinition; canWrite: boolean }) {
  const queryClient = useQueryClient()
  const navigate = useNavigate()
  const [start] = useState(() => (field ? toFieldForm(field) : emptyField))
  const [form, setForm] = useState(start)
  const leave = () => void navigate({ to: closeTo, ignoreBlocker: true })
  const save = useMutation({
    mutationFn: () =>
      field
        ? rpc.admin.fieldDefinitions.update({ id: field.id, patch: toFieldPatch(form) })
        : rpc.admin.fieldDefinitions.create(toFieldCreate(entity, form)),
    onSuccess: () => {
      toast.success(field ? m.custom_field_saved() : m.custom_field_added())
      void queryClient.invalidateQueries({ queryKey: rpc.admin.fieldDefinitions.key() })
      leave()
    },
  })
  const dirty = JSON.stringify(form) !== JSON.stringify(start)

  return (
    <SettingsForm
      title={field ? field.name : m.new_custom_field()}
      closeTo={closeTo}
      parent={parent}
      canSave={canWrite}
      dirty={dirty}
      saveDisabled={!dirty || form.name.trim() === ""}
      isPending={save.isPending}
      onSave={() => save.mutate()}
      extra={field ? <FieldDefinitionDelete field={field} onDeleted={leave} /> : null}
    >
      {save.error ? <Alert variant="error">{toApiError(save.error).message}</Alert> : null}
      <FieldDefinitionForm
        entity={entity}
        form={form}
        created={field !== undefined}
        onChange={setForm}
      />
    </SettingsForm>
  )
}
