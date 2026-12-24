import {
  Alert,
  Button,
  cn,
  Heading,
  Hint,
  prompt,
  Skeleton,
  Tabs,
  TabsContent,
  TabsList,
  TabsTrigger,
  toast,
} from "@openmers/ui"
import { Code, Eye } from "@openmers/ui/icons"
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query"
import { useBlocker } from "@tanstack/react-router"
import { type FormEvent, useState } from "react"
import { rowCardClass } from "../../components/LinkRows"
import { rpc } from "../../lib/api"
import { toApiError } from "../../lib/apiError"
import { hasOwnTexts, languageName } from "../../lib/languages"
import { usePermissions } from "../../lib/permissions"
import { m } from "../../paraglide/messages.js"
import { NOTIFICATION_LABELS, type NotificationType, type TemplateDraft } from "./notificationTypes"
import { TemplateFields } from "./TemplateFields"
import { TemplateLanguage } from "./TemplateLanguage"
import { TemplatePreview } from "./TemplatePreview"
import { TestSendResult } from "./TestSendResult"

type Target = { type: NotificationType; lang: string }

const templates = rpc.admin.notifications.templates

/** The mail in one language at a time: as the reader sees it, or its subject and HTML to edit. */
export function TemplateEditor({
  type,
  languages,
}: {
  type: NotificationType
  /** The shop's languages, its main one first. */
  languages: string[]
}) {
  const queryClient = useQueryClient()
  const canWrite = usePermissions().can("settings:write")
  const [lang, setLang] = useState(languages[0] ?? "en")
  // Edits are kept per language, so switching never drops an unsaved text.
  const [drafts, setDrafts] = useState<Partial<Record<string, TemplateDraft>>>({})
  const dirty = Object.values(drafts).some(Boolean)
  const stored = useQuery(templates.get.queryOptions({ input: { type, lang } }))
  const draft = drafts[lang]
  const text = draft ?? stored.data

  useBlocker({
    disabled: !dirty,
    enableBeforeUnload: dirty,
    shouldBlockFn: async () =>
      !(await prompt({
        title: m.discard_changes(),
        description: m.this_template_has_unsaved_changes(),
        confirmText: m.discard(),
      })),
  })

  const written =
    (message: string) =>
    async (_result: unknown, { lang }: { lang: string }) => {
      toast.success(message)
      await queryClient.invalidateQueries({ queryKey: rpc.admin.notifications.key() })
      setDrafts((previous) => ({ ...previous, [lang]: undefined }))
    }
  const onError = (error: unknown) => toast.error(toApiError(error).message)
  const save = useMutation({
    mutationFn: (input: Target & TemplateDraft) => templates.save(input),
    onSuccess: written(m.template_saved()),
    onError,
  })
  const reset = useMutation({
    mutationFn: (input: Target) => templates.reset(input),
    onSuccess: written(m.template_reset_to_default()),
    onError,
  })
  const testSend = useMutation({
    mutationFn: (input: Target & Partial<TemplateDraft>) => rpc.admin.notifications.testSend(input),
    onError,
  })

  async function askReset() {
    const label = NOTIFICATION_LABELS[type]
    const confirmed = await prompt({
      title: m.reset_template(),
      description: m.reset_the_template_for_to_its_built_in({ lang: languageName(lang), label }),
      confirmText: m.reset(),
    })
    if (confirmed) reset.mutate({ type, lang })
  }
  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (draft) save.mutate({ type, lang, ...draft })
  }

  const sent = testSend.variables?.lang === lang ? testSend.data : undefined
  const translated = hasOwnTexts(lang) || stored.data?.customized !== false
  return (
    <Tabs defaultValue="preview" asChild>
      <form className="flex flex-col gap-3" onSubmit={submit} noValidate>
        <div className="flex flex-wrap items-center gap-2">
          <Heading level="h2" className="me-auto">
            {m.e_mail()}
          </Heading>
          <TabsList aria-label={m.preview_or_edit()}>
            <TabsTrigger value="preview" aria-label={m.preview()} title={m.preview()}>
              <Eye aria-hidden />
            </TabsTrigger>
            <TabsTrigger value="code" aria-label={m.edit()} title={m.edit()}>
              <Code aria-hidden />
            </TabsTrigger>
          </TabsList>
          <TemplateLanguage languages={languages} value={lang} onChange={setLang} />
          {canWrite ? (
            <Button
              type="button"
              variant="secondary"
              size="small"
              isLoading={testSend.isPending}
              onClick={() => testSend.mutate({ type, lang, ...draft })}
            >
              {m.send_test_to_me()}
            </Button>
          ) : null}
        </div>
        {translated ? null : (
          <Alert variant="info">
            {m.template_not_translated({ language: languageName(lang) })}
          </Alert>
        )}
        {sent ? <TestSendResult status={sent.status} error={sent.error} /> : null}
        <div className={cn(rowCardClass, "p-4")}>
          {stored.error ? (
            <Alert variant="error">{toApiError(stored.error).message}</Alert>
          ) : !text ? (
            <Skeleton className="h-96 w-full" />
          ) : (
            <>
              <TabsContent value="preview">
                <TemplatePreview type={type} lang={lang} draft={draft} />
              </TabsContent>
              <TabsContent value="code">
                <TemplateFields
                  lang={lang}
                  text={text}
                  variables={stored.data?.variables ?? []}
                  disabled={!canWrite}
                  onChange={(next) => setDrafts((previous) => ({ ...previous, [lang]: next }))}
                />
              </TabsContent>
            </>
          )}
        </div>
        {canWrite ? (
          <div className="flex justify-end gap-2">
            {stored.data?.customized ? (
              <Button
                type="button"
                variant="secondary"
                size="small"
                isLoading={reset.isPending}
                onClick={() => void askReset()}
              >
                {m.reset_to_default()}
              </Button>
            ) : null}
            <Button type="submit" size="small" disabled={!draft} isLoading={save.isPending}>
              {m.save()}
            </Button>
          </div>
        ) : (
          <Hint>{m.you_have_read_only_access_to_notification_templates()}</Hint>
        )}
      </form>
    </Tabs>
  )
}
