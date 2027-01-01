import { Alert, SkeletonPage, toast } from "@openmers/ui"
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
import { isComplete, toFieldForm, toFieldPatch } from "./fieldForm"
import type { FieldDefinition, FieldEntity } from "./fieldTypes"

type Place = { entity: FieldEntity; closeTo: string; parent: string }

/** One field of a kind of record; a new one is made in `NewField`. */
export function FieldDefinitionPage({ field: opened, ...place }: Place & { field: string }) {
  const canWrite = usePermissions().can("settings:write")
  const query = useQuery(rpc.admin.fieldDefinitions.list.queryOptions({ input: {} }))
  if (query.error) return <Alert variant="error">{toApiError(query.error).message}</Alert>
  if (!query.data) return <SkeletonPage />
  const field = query.data.items.find(({ id, entity }) => id === opened && entity === place.entity)
  if (!field) return <NotFound />
  return <FieldPageForm key={opened} field={field} canWrite={canWrite} {...place} />
}

function FieldPageForm({
  entity,
  field,
  canWrite,
  closeTo,
  parent,
}: Place & { field: FieldDefinition; canWrite: boolean }) {
  const queryClient = useQueryClient()
  const navigate = useNavigate()
  const [start] = useState(() => toFieldForm(field))
  const [form, setForm] = useState(start)
  const leave = () => void navigate({ to: closeTo, ignoreBlocker: true })
  const save = useMutation({
    mutationFn: () =>
      rpc.admin.fieldDefinitions.update({ id: field.id, patch: toFieldPatch(entity, form) }),
    onSuccess: () => {
      toast.success(m.custom_field_saved())
      void queryClient.invalidateQueries({ queryKey: rpc.admin.fieldDefinitions.key() })
      leave()
    },
  })
  const dirty = JSON.stringify(form) !== JSON.stringify(start)

  return (
    <SettingsForm
      title={field.name}
      closeTo={closeTo}
      parent={parent}
      canSave={canWrite}
      cards
      dirty={dirty}
      saveDisabled={!dirty || !isComplete(form)}
      isPending={save.isPending}
      onSave={() => save.mutate()}
      extra={<FieldDefinitionDelete field={field} onDeleted={leave} />}
    >
      {save.error ? <Alert variant="error">{toApiError(save.error).message}</Alert> : null}
      <FieldDefinitionForm entity={entity} form={form} created onChange={setForm} />
    </SettingsForm>
  )
}
