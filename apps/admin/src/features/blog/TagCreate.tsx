import { Container, Heading, toast } from "@openmers/ui"
import { useMutation } from "@tanstack/react-query"
import { useNavigate } from "@tanstack/react-router"
import { useState } from "react"
import { rpc } from "../../lib/api"
import { toApiError } from "../../lib/apiError"
import { useShopLanguages } from "../../lib/languages"
import { usePermissions } from "../../lib/permissions"
import { m } from "../../paraglide/messages.js"
import { PageContainer } from "../shell/PageContainer"
import { TagForm } from "./TagForm"
import { buildTagCreate, emptyTag, type TagErrors, type TagFormValues } from "./tagsForm"

export function TagCreate() {
  const navigate = useNavigate()
  const { can } = usePermissions()
  const languages = useShopLanguages()
  const [values, setValues] = useState<TagFormValues>(() => emptyTag(languages))
  const [errors, setErrors] = useState<TagErrors>({})

  const create = useMutation({
    mutationFn: async () => {
      const { input, errors: found } = buildTagCreate(values)
      if (Object.keys(found).length > 0) throw Object.assign(new Error("invalid"), { found })
      return rpc.admin.postTags.create(input)
    },
    onSuccess: (result) => {
      toast.success(m.tag_created())
      void navigate({ to: "/blog/tags/$tagId", params: { tagId: result.publicId } })
    },
    onError: (error) => {
      const found = (error as { found?: TagErrors }).found
      setErrors(found ?? { form: toApiError(error).message })
    },
  })

  return (
    <PageContainer>
      <Container>
        <Heading level="h1">{m.new_tag()}</Heading>
      </Container>
      <TagForm
        mode="create"
        values={values}
        errors={errors}
        canSave={can("pages:write")}
        pending={create.isPending}
        onChange={setValues}
        onSubmit={() => create.mutate()}
      />
    </PageContainer>
  )
}
