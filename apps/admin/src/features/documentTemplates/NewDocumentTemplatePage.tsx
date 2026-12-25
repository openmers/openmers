import { Alert, Skeleton, toast } from "@openmers/ui"
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query"
import { useNavigate } from "@tanstack/react-router"
import { rpc } from "../../lib/api"
import { toApiError } from "../../lib/apiError"
import { m } from "../../paraglide/messages.js"
import { DocumentTemplateForm, type TemplateDraft } from "./DocumentTemplateForm"
import { templateName } from "./templateNames"

const templates = rpc.admin.documents.templates

/** A document of the shop's own: empty, or a copy of `from`. */
export function NewDocumentTemplatePage({ from }: { from?: string }) {
  const queryClient = useQueryClient()
  const navigate = useNavigate()
  // An empty one asks as well: the variables are the same for every document.
  const source = useQuery(templates.get.queryOptions({ input: { id: from ?? "packing_slip" } }))
  const create = useMutation({
    mutationFn: ({ name, html }: TemplateDraft) => templates.create({ name, html }),
    onSuccess: async ({ id }) => {
      toast.success(m.document_created())
      await navigate({
        to: "/settings/shipping/documents/$documentId",
        params: { documentId: id },
        replace: true,
        ignoreBlocker: true,
      })
      await queryClient.invalidateQueries({ queryKey: templates.key() })
    },
  })
  if (source.error) return <Alert variant="error">{toApiError(source.error).message}</Alert>
  if (!source.data) return <Skeleton className="h-96 w-full" />
  return (
    <DocumentTemplateForm
      key={from}
      title={m.new_document()}
      hint={m.document_template_hint()}
      start={{
        name: from ? m.copy_of({ name: templateName(source.data) }) : "",
        html: from ? source.data.html : "",
        fields: null,
      }}
      variables={source.data.variables}
      named
      isNew
      saving={create.isPending}
      error={create.error ? toApiError(create.error).message : undefined}
      onSave={(draft) => create.mutate(draft)}
    />
  )
}
