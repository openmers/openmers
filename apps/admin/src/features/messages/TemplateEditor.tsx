import { Alert, Button, Container, prompt, SkeletonPage, toast } from "@openmers/ui"
import { Copy, Trash2 } from "@openmers/ui/icons"
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query"
import { useNavigate } from "@tanstack/react-router"
import { type FormEvent, useState } from "react"
import { SettingsPage } from "../../components/SettingsPage"
import { rpc } from "../../lib/api"
import { toApiError } from "../../lib/apiError"
import { usePermissions } from "../../lib/permissions"
import { useUnsavedGuard } from "../../lib/useUnsavedGuard"
import { m } from "../../paraglide/messages.js"
import { NotFound } from "../shell/NotFound"
import { usePageTitle } from "../shell/usePageTitle"
import { TextField } from "./BlockFields"
import { BlocksPreview } from "./BlocksPreview"
import { ContentFields, contentOf, type SavedContent, savedOf } from "./ContentFields"
import { StartGallery } from "./StartGallery"
import { type MessageTemplate, useStarts } from "./starts"

/** Chooses what a new template starts from, then writes it. */
export function NewTemplatePage({ from }: { from?: string }) {
  const canWrite = usePermissions().can("customers:write")
  const starts = useStarts()
  if (!canWrite) return <NotFound />
  if (starts.error) return <Alert variant="error">{toApiError(starts.error).message}</Alert>
  if (!starts.own) return <SkeletonPage />
  const start = from && starts.find(from)
  if (start) return <Editor key={from} template={null} start={start} />
  return (
    <SettingsPage title={m.tpl_new()} hint={m.you_can_change_everything_afterwards()} wide>
      <StartGallery starts={starts} to="/message-templates/new" />
    </SettingsPage>
  )
}

export function TemplatePage({ id }: { id: string }) {
  const query = useQuery(rpc.admin.messageTemplates.get.queryOptions({ input: { id } }))
  usePageTitle(query.data?.name)
  if (query.error) return <Alert variant="error">{toApiError(query.error).message}</Alert>
  if (!query.data) return <SkeletonPage />
  return <Editor template={query.data} start={query.data} />
}

function Editor({ template, start }: { template: MessageTemplate | null; start: SavedContent }) {
  const canWrite = usePermissions().can("customers:write")
  const navigate = useNavigate()
  const queryClient = useQueryClient()
  const [name, setName] = useState(template?.name ?? "")
  const [content, setContent] = useState(() => contentOf(start))
  const [dirty, setDirty] = useState(false)
  useUnsavedGuard(dirty, m.your_changes_have_not_been_saved())
  const saved = savedOf(content)
  const refresh = () =>
    queryClient.invalidateQueries({ queryKey: rpc.admin.messageTemplates.key() })
  const open = (templateId: string) =>
    navigate({ to: "/message-templates/$templateId", params: { templateId }, ignoreBlocker: true })
  const onError = (error: unknown) => toast.error(toApiError(error).message)

  const save = useMutation({
    mutationFn: () =>
      template
        ? rpc.admin.messageTemplates.update({ id: template.id, name, ...saved })
        : rpc.admin.messageTemplates.create({ name, ...saved }),
    onSuccess: async ({ id }) => {
      setDirty(false)
      toast.success(m.tpl_saved())
      void refresh()
      if (!template) await open(id)
    },
    onError,
  })
  const duplicate = useMutation({
    mutationFn: (id: string) => rpc.admin.messageTemplates.duplicate({ id }),
    onSuccess: async ({ id }) => {
      void refresh()
      await open(id)
    },
    onError,
  })
  const remove = useMutation({
    mutationFn: (id: string) => rpc.admin.messageTemplates.delete({ id }),
    onSuccess: async () => {
      await navigate({ to: "/message-templates", ignoreBlocker: true })
      void refresh()
    },
    onError,
  })
  async function askRemove({ id, name }: MessageTemplate) {
    const title = m.delete_2({ name })
    const description = m.tpl_delete_hint()
    if (await prompt({ title, description, confirmText: m.delete() })) remove.mutate(id)
  }
  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    save.mutate()
  }
  return (
    <SettingsPage title={template?.name ?? m.tpl_new()} wide>
      <form onSubmit={submit} noValidate className="grid items-start gap-6 xl:grid-cols-2">
        <fieldset className="flex min-w-0 flex-col gap-4" disabled={!canWrite || save.isPending}>
          <Container>
            <TextField
              label={m.name()}
              value={name}
              maxLength={120}
              hint={m.tpl_name_hint()}
              onChange={(next) => {
                setName(next)
                setDirty(true)
              }}
            />
          </Container>
          <ContentFields
            value={content}
            sameChannel={template !== null}
            onChange={(next) => {
              setContent(next)
              setDirty(true)
            }}
          />
          <div className="flex flex-wrap justify-end gap-2">
            {template ? (
              <>
                <Button
                  type="button"
                  variant="danger"
                  className="me-auto"
                  isLoading={remove.isPending}
                  onClick={() => void askRemove(template)}
                >
                  <Trash2 aria-hidden />
                  {m.delete()}
                </Button>
                <Button
                  type="button"
                  variant="secondary"
                  disabled={dirty}
                  isLoading={duplicate.isPending}
                  onClick={() => duplicate.mutate(template.id)}
                >
                  <Copy aria-hidden />
                  {m.duplicate()}
                </Button>
              </>
            ) : null}
            <Button
              type="submit"
              isLoading={save.isPending}
              disabled={name.trim() === "" || (template !== null && !dirty)}
            >
              {m.save()}
            </Button>
          </div>
        </fieldset>
        <div className="xl:sticky xl:top-4">
          <BlocksPreview content={saved} />
        </div>
      </form>
    </SettingsPage>
  )
}
