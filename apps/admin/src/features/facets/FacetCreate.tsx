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
import { FacetForm } from "./FacetForm"
import { buildFacetCreate, emptyFacet, type FacetErrors, type FacetFormValues } from "./facetsForm"

/** New facet; names are collected for every language the channels use. */
export function FacetCreate() {
  const navigate = useNavigate()
  const { can } = usePermissions()
  const languages = useShopLanguages()
  const [values, setValues] = useState<FacetFormValues>(() => emptyFacet(languages))
  const [errors, setErrors] = useState<FacetErrors>({})

  const create = useMutation({
    mutationFn: (input: Parameters<typeof rpc.admin.facets.create>[0]) =>
      rpc.admin.facets.create(input),
    onSuccess: (result) => {
      toast.success(m.facet_created())
      void navigate({
        to: "/settings/facets/$facetCode",
        params: { facetCode: result.code },
      })
    },
    onError: (error) => setErrors({ form: toApiError(error).message }),
  })

  function submit() {
    const { input, errors: found } = buildFacetCreate(values)
    setErrors(found)
    if (Object.keys(found).length === 0) create.mutate(input)
  }

  return (
    <PageContainer>
      <Container>
        <Heading level="h1">{m.new_facet()}</Heading>
      </Container>
      <FacetForm
        mode="create"
        values={values}
        errors={errors}
        canSave={can("products:write")}
        pending={create.isPending}
        channelIds={[]}
        onChannelChange={() => undefined}
        onChange={setValues}
        onSubmit={submit}
      />
    </PageContainer>
  )
}
