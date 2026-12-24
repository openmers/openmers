import { Alert, Button, Container, toast } from "@openmers/ui"
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query"
import { useState } from "react"
import { rpc } from "../../lib/api"
import { toApiError } from "../../lib/apiError"
import { m } from "../../paraglide/messages.js"
import { CustomFieldsEditor, useFields } from "./CustomFieldsEditor"
import { type FieldValues, type RecordEntity, sameValues } from "./fieldTypes"

type Props = {
  entity: Exclude<RecordEntity, "product" | "variant">
  id: string
  canWrite: boolean
}

/** Custom fields of a record, saved on their own; no card when the shop has none for this kind. */
export function RecordFieldsCard(props: Props) {
  const { entity, id } = props
  const { fields } = useFields(entity)
  const query = useQuery({
    ...rpc.admin.recordFields.get.queryOptions({ input: { entity, id } }),
    enabled: fields.length > 0,
  })
  if (fields.length === 0) return null
  return (
    <Container className="flex flex-col gap-4">
      {query.error ? <Alert variant="error">{toApiError(query.error).message}</Alert> : null}
      {query.data ? <Form {...props} saved={query.data.values} /> : null}
    </Container>
  )
}

function Form({ entity, id, canWrite, saved }: Props & { saved: FieldValues }) {
  const queryClient = useQueryClient()
  const [base, setBase] = useState(saved)
  const [values, setValues] = useState(saved)
  const save = useMutation({
    mutationFn: () => rpc.admin.recordFields.set({ entity, id, values }),
    onSuccess: (result) => {
      setBase(result.values)
      setValues(result.values)
      toast.success(m.custom_fields_saved())
      void queryClient.invalidateQueries({
        queryKey: rpc.admin.recordFields.get.key({ input: { entity, id } }),
      })
    },
  })
  return (
    <>
      {save.error ? <Alert variant="error">{toApiError(save.error).message}</Alert> : null}
      <CustomFieldsEditor
        entity={entity}
        value={values}
        disabled={!canWrite}
        onChange={setValues}
      />
      {canWrite ? (
        <Button
          type="button"
          className="self-end"
          disabled={sameValues(base, values)}
          isLoading={save.isPending}
          onClick={() => save.mutate()}
        >
          {m.save_custom_fields()}
        </Button>
      ) : null}
    </>
  )
}
