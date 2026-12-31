import { Alert, Container, Heading, SkeletonCard, toast } from "@openmers/ui"
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query"
import { useState } from "react"
import { rpc } from "../../lib/api"
import { toApiError } from "../../lib/apiError"
import { mainTranslation, useShopLanguages } from "../../lib/languages"
import { usePermissions } from "../../lib/permissions"
import { m } from "../../paraglide/messages.js"
import { PageContainer } from "../shell/PageContainer"
import { TagDelete } from "./TagDelete"
import { TagForm } from "./TagForm"
import {
  buildTagUpdate,
  type PostTagDetail,
  type TagErrors,
  type TagFormValues,
  toTagValues,
} from "./tagsForm"

export function TagEdit({ publicId }: { publicId: string }) {
  const query = useQuery(rpc.admin.postTags.get.queryOptions({ input: { publicId } }))
  if (query.error) return <Alert variant="error">{toApiError(query.error).message}</Alert>
  if (!query.data) return <SkeletonCard className="h-48" />
  return <EditForm key={query.data.publicId} tag={query.data} />
}

/** Edits the translated names/slugs of one tag. */
function EditForm({ tag }: { tag: PostTagDetail }) {
  const queryClient = useQueryClient()
  const { can } = usePermissions()
  const canSave = can("pages:write")
  const [base, setBase] = useState(tag)
  const languages = useShopLanguages()
  const [values, setValues] = useState<TagFormValues>(() => toTagValues(tag, languages))
  const [errors, setErrors] = useState<TagErrors>({})

  const save = useMutation({
    mutationFn: async () => {
      const { input, errors: found } = buildTagUpdate(base, values)
      if (Object.keys(found).length > 0) throw Object.assign(new Error("invalid"), { found })
      return rpc.admin.postTags.update(input)
    },
    onSuccess: (result) => {
      toast.success(m.tag_saved())
      setBase((current) => ({ ...current, version: result.version }))
      void queryClient.invalidateQueries({
        queryKey: rpc.admin.postTags.get.key({ input: { publicId: result.publicId } }),
      })
    },
    onError: (error) => {
      const found = (error as { found?: TagErrors }).found
      setErrors(found ?? { form: toApiError(error).message })
    },
  })

  return (
    <PageContainer>
      <Container className="flex flex-wrap items-center justify-between gap-3">
        <Heading level="h1">
          {mainTranslation(values.translations, languages)?.name || base.publicId}
        </Heading>
        {canSave ? <TagDelete publicId={base.publicId} version={base.version} /> : null}
      </Container>
      <TagForm
        mode="edit"
        values={values}
        errors={errors}
        canSave={canSave}
        pending={save.isPending}
        onChange={setValues}
        onSubmit={() => save.mutate()}
      />
    </PageContainer>
  )
}
