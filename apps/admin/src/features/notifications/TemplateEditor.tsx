import {
  Alert,
  Button,
  cn,
  Heading,
  Hint,
  prompt,
  SkeletonCard,
  Tabs,
  TabsContent,
  TabsList,
  TabsTrigger,
  toast,
} from "@openmers/ui"
import { Code, Pencil, Send, Undo2 } from "@openmers/ui/icons"
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query"
import { type FormEvent, useState } from "react"
import { rowCardClass } from "../../components/LinkRows"
import { rpc } from "../../lib/api"
import { toApiError } from "../../lib/apiError"
import { hasOwnTexts, languageName } from "../../lib/languages"
import { usePermissions } from "../../lib/permissions"
import { useUnsavedGuard } from "../../lib/useUnsavedGuard"
import { m } from "../../paraglide/messages.js"
import { MailWords } from "./MailWords"
import { NOTIFICATION_LABELS, type NotificationType, type TemplateDraft } from "./notificationTypes"
import { TemplateFields } from "./TemplateFields"
import { TemplateLanguage } from "./TemplateLanguage"
import { TemplatePreview } from "./TemplatePreview"
import { TestSendResult } from "./TestSendResult"

type Target = { type: NotificationType; lang: string }

const templates = rpc.admin.notifications.templates

/** The mail in one language at a time: its sentences or its HTML to edit, and how the reader sees it. */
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

  useUnsavedGuard(dirty, m.this_template_has_unsaved_changes())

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

  const edit = (next: TemplateDraft) => setDrafts((previous) => ({ ...previous, [lang]: next }))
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
    <Tabs defaultValue="words" asChild>
      <form className="flex flex-col gap-3" onSubmit={submit} noValidate>
        <div className="flex flex-wrap items-center gap-2">
          <Heading level="h2" className="me-auto">
            {m.e_mail()}
          </Heading>
          <TabsList aria-label={m.mail_words_or_code()}>
            <TabsTrigger value="words">
              <Pencil aria-hidden />
              {m.mail_words()}
            </TabsTrigger>
            <TabsTrigger value="code">
              <Code aria-hidden />
              {m.mail_code()}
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
              <Send aria-hidden />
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
            <SkeletonCard className="h-96" />
          ) : (
            <div className="@container">
              <div className="grid gap-4 has-[#mail-subject]:@3xl:grid-cols-2">
                <TabsContent value="words">
                  <MailWords text={text} disabled={!canWrite} onChange={edit} />
                </TabsContent>
                <TabsContent value="code">
                  <TemplateFields
                    lang={lang}
                    text={text}
                    variables={stored.data?.variables ?? []}
                    disabled={!canWrite}
                    onChange={edit}
                  />
                </TabsContent>
                <TemplatePreview type={type} lang={lang} draft={draft} />
              </div>
            </div>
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
                <Undo2 aria-hidden />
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
