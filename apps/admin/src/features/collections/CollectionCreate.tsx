import { Container, Heading, toast } from "@openmers/ui"
import { useMutation, useQuery } from "@tanstack/react-query"
import { useNavigate } from "@tanstack/react-router"
import { useState } from "react"
import { rpc } from "../../lib/api"
import { toApiError } from "../../lib/apiError"
import { useShopLanguages } from "../../lib/languages"
import { usePermissions } from "../../lib/permissions"
import { m } from "../../paraglide/messages.js"
import { CollectionForm, type ParentOption } from "./CollectionForm"
import { CollectionRuleEditor } from "./CollectionRuleEditor"
import {
  buildCollectionCreate,
  type CollectionErrors,
  type CollectionFormValues,
  emptyCollection,
  ruleSelection,
} from "./collectionsForm"

export function CollectionCreate() {
  const navigate = useNavigate()
  const { can } = usePermissions()
  const languages = useShopLanguages()
  const [values, setValues] = useState<CollectionFormValues>(() => emptyCollection(languages))
  const [rule, setRule] = useState(() => ruleSelection(null))
  const [errors, setErrors] = useState<CollectionErrors>({})
  const list = useQuery({
    ...rpc.admin.collections.list.queryOptions({ input: { limit: 100 } }),
    enabled: can("products:read"),
  })
  const parents: ParentOption[] = (list.data?.items ?? []).map((item) => ({
    publicId: item.publicId,
    label: item.name || item.slug || item.publicId,
  }))

  const create = useMutation({
    mutationFn: (input: Parameters<typeof rpc.admin.collections.create>[0]) =>
      rpc.admin.collections.create(input),
    onSuccess: (result) => {
      toast.success(m.collection_created())
      void navigate({ to: "/collections/$collectionId", params: { collectionId: result.publicId } })
    },
    onError: (error) => setErrors({ form: toApiError(error).message }),
  })

  function submit() {
    const { input, errors: found } = buildCollectionCreate(values, rule)
    setErrors(found)
    if (Object.keys(found).length === 0) create.mutate(input)
  }

  return (
    <CollectionForm
      mode="create"
      values={values}
      errors={errors}
      canSave={can("products:write")}
      pending={create.isPending}
      parents={parents}
      channelIds={[]}
      onChannelChange={() => undefined}
      onChange={setValues}
      onSubmit={submit}
      ruleEditor={
        <CollectionRuleEditor
          mode={rule.mode}
          values={rule.values}
          conditions={rule.conditions}
          canWrite={can("products:write")}
          onChange={setRule}
          manualHint={m.pick_products_by_hand_after_creating_the_collection()}
        />
      }
      header={
        <Container>
          <Heading level="h1">{m.new_collection()}</Heading>
        </Container>
      }
    />
  )
}
