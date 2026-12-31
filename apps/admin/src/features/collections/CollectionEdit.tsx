import { Alert, Container, Heading, SkeletonCard, toast } from "@openmers/ui"
import { ListFilter } from "@openmers/ui/icons"
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query"
import { useState } from "react"
import { LinkRow, LinkRows } from "../../components/LinkRows"
import { rpc } from "../../lib/api"
import { toApiError } from "../../lib/apiError"
import { filledTranslations, mainTranslation, useShopLanguages } from "../../lib/languages"
import { usePermissions } from "../../lib/permissions"
import { m } from "../../paraglide/messages.js"
import { sameChannels } from "../channels/channelIds"
import { RecordFieldsCard } from "../customFields/RecordFieldsCard"
import { usePageTitle } from "../shell/usePageTitle"
import { CollectionDelete } from "./CollectionDelete"
import { CollectionForm, type ParentOption } from "./CollectionForm"
import { CollectionProducts } from "./CollectionProducts"
import { CollectionRuleEditor } from "./CollectionRuleEditor"
import {
  buildCollectionUpdate,
  type CollectionDetail,
  type CollectionErrors,
  type CollectionUpdateInput,
  ruleFromSelection,
  ruleSelection,
  toCollectionValues,
} from "./collectionsForm"
import { DuplicateCollectionButton } from "./DuplicateCollectionButton"

export function CollectionEdit({ publicId }: { publicId: string }) {
  const query = useQuery(rpc.admin.collections.get.queryOptions({ input: { publicId } }))
  const record = query.data
  const languages = useShopLanguages()
  usePageTitle(
    record ? mainTranslation(record.translations, languages)?.name || record.publicId : null,
  )
  if (query.error) return <Alert variant="error">{toApiError(query.error).message}</Alert>
  if (!query.data) return <SkeletonCard className="h-48" />
  return <EditForm key={query.data.publicId} collection={query.data} />
}

/** Edits fields, translations, channels and membership; parent/position changes go through `move`. */
function EditForm({ collection }: { collection: CollectionDetail }) {
  const queryClient = useQueryClient()
  const { can } = usePermissions()
  const canSave = can("products:write")
  const canReadChannels = can("channels:read")
  const channels = useQuery({
    ...rpc.admin.channels.list.queryOptions(),
    enabled: canReadChannels,
  })
  const list = useQuery({
    ...rpc.admin.collections.list.queryOptions({ input: { limit: 100 } }),
    enabled: can("products:read"),
  })
  const parents: ParentOption[] = (list.data?.items ?? [])
    .filter((item) => item.publicId !== collection.publicId)
    .map((item) => ({ publicId: item.publicId, label: item.name || item.slug || item.publicId }))

  const [base, setBase] = useState(collection)
  const languages = useShopLanguages()
  const [values, setValues] = useState(() => toCollectionValues(collection, languages))
  const [channelIds, setChannelIds] = useState<string[]>(() => [...collection.channelIds])
  const [errors, setErrors] = useState<CollectionErrors>({})
  const [rule, setRule] = useState(() => ruleSelection(collection.rule))

  const save = useMutation({
    mutationFn: async (input: CollectionUpdateInput) => {
      const result = await rpc.admin.collections.update(input)
      // The update is committed even if move/setChannels fails, so a retry must send the new version.
      setBase((current) => ({ ...current, version: result.version }))
      const nextParentId = values.parentId === "" ? null : values.parentId
      const nextPosition = values.position.trim() === "" ? base.position : Number(values.position)
      if (nextParentId !== base.parentId || nextPosition !== base.position) {
        await rpc.admin.collections.move({
          publicId: result.publicId,
          parentId: nextParentId,
          position: nextPosition,
        })
      }
      if (canReadChannels && !sameChannels(channelIds, base.channelIds)) {
        await rpc.admin.collections.setChannels({ publicId: result.publicId, channelIds })
      }
      return result
    },
    onSuccess: (result) => {
      toast.success(m.collection_saved())
      setBase((current) => ({
        ...current,
        version: result.version,
        parentId: values.parentId === "" ? null : values.parentId,
        position: values.position.trim() === "" ? current.position : Number(values.position),
        channelIds,
        inheritFilters: values.inheritFilters,
        imageMediaId: values.imageMediaId || null,
        defaultSort: values.defaultSort,
        translations: filledTranslations(values.translations, current.translations).map((item) => ({
          lang: item.lang,
          name: item.name.trim(),
          slug: item.slug.trim(),
          description: item.description || null,
          seoTitle: item.seoTitle || null,
          seoDescription: item.seoDescription || null,
        })),
      }))
      void queryClient.invalidateQueries({
        queryKey: rpc.admin.collections.get.key({ input: { publicId: result.publicId } }),
      })
    },
    onError: (error) => setErrors({ form: toApiError(error).message }),
  })

  const saveRule = useMutation({
    mutationFn: async () => {
      const next = ruleFromSelection(rule)
      const result = await rpc.admin.collections.update({
        publicId: base.publicId,
        version: base.version,
        patch: {},
        rule: next,
      })
      return { version: result.version, rule: next }
    },
    onSuccess: ({ version, rule: saved }) => {
      toast.success(saved ? m.rule_saved_members_update_shortly() : m.collection_is_manual())
      setBase((current) => ({ ...current, version, rule: saved }))
      void queryClient.invalidateQueries({
        queryKey: rpc.admin.collections.get.key({ input: { publicId: base.publicId } }),
      })
    },
    onError: (error) => toast.error(toApiError(error).message),
  })

  function submit() {
    const built = buildCollectionUpdate(base, values)
    setErrors(built.errors)
    if (Object.keys(built.errors).length === 0) save.mutate(built.input)
  }

  return (
    <CollectionForm
      mode="edit"
      values={values}
      errors={errors}
      imageUrl={values.imageMediaId === collection.imageMediaId ? collection.imageUrl : null}
      canSave={canSave}
      pending={save.isPending}
      parents={parents}
      inheritedFilters={base.inheritedFilters}
      channels={canReadChannels ? channels.data : undefined}
      channelIds={channelIds}
      onChannelChange={setChannelIds}
      onChange={setValues}
      onSubmit={() => submit()}
      header={
        <Container className="flex flex-wrap items-center justify-between gap-3">
          <Heading level="h1">
            {mainTranslation(values.translations, languages)?.name || base.publicId}
          </Heading>
          <div className="flex items-center gap-2">
            {canSave ? <DuplicateCollectionButton publicId={base.publicId} /> : null}
            {can("products:delete") ? (
              <CollectionDelete publicId={base.publicId} version={base.version} />
            ) : null}
          </div>
        </Container>
      }
      mainExtra={
        <>
          <LinkRows label={m.filter_pages()}>
            <LinkRow
              link={{
                to: "/collections/$collectionId/filter-pages",
                params: { collectionId: base.publicId },
              }}
              icon={ListFilter}
              title={m.filter_pages()}
              hint={m.filter_pages_hint()}
            />
          </LinkRows>
          <RecordFieldsCard entity="collection" id={base.publicId} canWrite={canSave} />
          <Container>
            <CollectionRuleEditor
              mode={rule.mode}
              values={rule.values}
              conditions={rule.conditions}
              canWrite={canSave}
              onChange={setRule}
              onSave={() => saveRule.mutate()}
              pending={saveRule.isPending}
            />
          </Container>
          <Container>
            <CollectionProducts
              collection={base}
              canWrite={canSave && base.rule === null}
              onSaved={(productPublicIds) =>
                setBase((current) => ({ ...current, productPublicIds }))
              }
            />
          </Container>
        </>
      }
    />
  )
}
