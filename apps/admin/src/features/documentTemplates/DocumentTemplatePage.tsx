import { Alert, Button, buttonVariants, prompt, SkeletonPage, toast } from "@openmers/ui"
import { Copy, Trash2, Undo2 } from "@openmers/ui/icons"
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query"
import { Link, useNavigate } from "@tanstack/react-router"
import { useState } from "react"
import { rpc } from "../../lib/api"
import { toApiError } from "../../lib/apiError"
import { usePermissions } from "../../lib/permissions"
import { m } from "../../paraglide/messages.js"
import { usePageTitle } from "../shell/usePageTitle"
import { DocumentTemplateForm, type TemplateDraft } from "./DocumentTemplateForm"
import { type DocumentTemplate, templateName } from "./templateNames"

const templates = rpc.admin.documents.templates

export function DocumentTemplatePage({ id }: { id: string }) {
  const query = useQuery(templates.get.queryOptions({ input: { id } }))
  // A reset shows the first form again; a saved change keeps what is on the screen.
  const [resets, setResets] = useState(0)
  if (query.error) return <Alert variant="error">{toApiError(query.error).message}</Alert>
  if (!query.data) return <SkeletonPage />
  return (
    <Edit
      key={`${id}-${resets}`}
      template={query.data}
      onReset={() => setResets((count) => count + 1)}
    />
  )
}

function Edit({ template, onReset }: { template: DocumentTemplate; onReset: () => void }) {
  const { id, kind, customized } = template
  const own = kind === "custom"
  const title = templateName(template)
  const queryClient = useQueryClient()
  const navigate = useNavigate()
  const canWrite = usePermissions().can("settings:write")
  usePageTitle(title)

  const refresh = () => queryClient.invalidateQueries({ queryKey: templates.key() })
  const save = useMutation({
    mutationFn: ({ name, html, fields }: TemplateDraft) =>
      templates.update({
        id,
        ...(own ? { name } : {}),
        ...(kind === "pick_list" ? { fields } : { html }),
      }),
    onSuccess: async () => {
      toast.success(m.document_saved())
      await refresh()
    },
  })
  const remove = useMutation({
    mutationFn: () => templates.delete({ id }),
    onSuccess: async () => {
      if (own) {
        toast.success(m.document_deleted())
        await navigate({ to: "/settings/shipping", ignoreBlocker: true })
      }
      await refresh()
      if (!own) {
        toast.success(m.template_reset_to_default())
        onReset()
      }
    },
    onError: (error) => toast.error(toApiError(error).message),
  })
  async function askRemove() {
    const confirmed = await prompt({
      title: own ? m.delete_document() : m.reset_document(),
      description: own ? m.delete_document_hint({ name: title }) : m.reset_document_hint(),
      confirmText: own ? m.delete() : m.reset(),
      ...(own ? { variant: "danger" as const } : {}),
    })
    if (confirmed) remove.mutate()
  }

  return (
    <DocumentTemplateForm
      title={title}
      hint={kind === "pick_list" ? m.pick_list_hint() : m.document_template_hint()}
      start={{ ...template, name: template.name ?? "" }}
      variables={template.variables}
      named={own}
      readOnly={!canWrite}
      saving={save.isPending}
      error={save.error ? toApiError(save.error).message : undefined}
      onSave={(draft, saved) => save.mutate(draft, { onSuccess: saved })}
      action={
        canWrite ? (
          <>
            {kind === "pick_list" ? null : (
              <Link
                to="/settings/shipping/documents/new"
                search={{ from: id }}
                className={buttonVariants({ size: "small", variant: "secondary" })}
              >
                <Copy aria-hidden />
                {m.duplicate()}
              </Link>
            )}
            {own || customized ? (
              <Button
                type="button"
                size="small"
                variant={own ? "danger" : "secondary"}
                isLoading={remove.isPending}
                onClick={() => void askRemove()}
              >
                {own ? <Trash2 aria-hidden /> : <Undo2 aria-hidden />}
                {own ? m.delete() : m.reset_to_default()}
              </Button>
            ) : null}
          </>
        ) : null
      }
    />
  )
}
