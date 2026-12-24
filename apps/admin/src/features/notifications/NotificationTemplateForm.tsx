import {
  Alert,
  Button,
  Heading,
  Hint,
  Input,
  Label,
  prompt,
  Tabs,
  TabsContent,
  TabsList,
  TabsTrigger,
  Text,
  Textarea,
  toast,
} from "@openmers/ui"
import { useMutation, useQueryClient } from "@tanstack/react-query"
import { type FormEvent, useState } from "react"
import { LanguageLabel } from "../../components/LanguageLabel"
import { rpc } from "../../lib/api"
import { toApiError } from "../../lib/apiError"
import { hasOwnTexts, languageName } from "../../lib/languages"
import { usePermissions } from "../../lib/permissions"
import { m } from "../../paraglide/messages.js"
import { NOTIFICATION_LABELS, type NotificationType, type TemplateDraft } from "./notificationTypes"
import { TemplatePreview } from "./TemplatePreview"
import { TestSendResult } from "./TestSendResult"

/** Language tabs, editable subject/HTML, variables, sandboxed preview, save/reset/test-send. */
export function NotificationTemplateForm({
  type,
  onBack,
  languages,
  views,
  variables,
  customized,
}: {
  type: NotificationType
  onBack: () => void
  /** The shop's languages, its main one first. */
  languages: string[]
  views: Record<string, TemplateDraft>
  variables: Record<string, string[]>
  /** Languages with a text the shop wrote itself. */
  customized: string[]
}) {
  const queryClient = useQueryClient()
  const canWrite = usePermissions().can("settings:write")
  const [lang, setLang] = useState(languages[0] ?? "en")
  // Edits are kept per language, so switching tabs never drops an unsaved template.
  const [drafts, setDrafts] = useState<Partial<Record<string, TemplateDraft>>>({})

  const draftFor = (value: string) => drafts[value] ?? views[value] ?? { subject: "", html: "" }

  function patch(value: string, next: Partial<TemplateDraft>) {
    setDrafts((previous) => ({ ...previous, [value]: { ...draftFor(value), ...next } }))
  }

  const invalidate = (value: string) => {
    void queryClient.invalidateQueries({ queryKey: rpc.admin.notifications.list.key() })
    void queryClient.invalidateQueries({
      queryKey: rpc.admin.notifications.templates.get.key({ input: { type, lang: value } }),
    })
  }

  const save = useMutation({
    mutationFn: (value: string) =>
      rpc.admin.notifications.templates.save({ type, lang: value, ...draftFor(value) }),
    onSuccess: (_result, value) => {
      setDrafts((previous) => ({ ...previous, [value]: undefined }))
      invalidate(value)
      toast.success(m.template_saved())
    },
    onError: (error) => toast.error(toApiError(error).message),
  })

  const reset = useMutation({
    mutationFn: (value: string) => rpc.admin.notifications.templates.reset({ type, lang: value }),
    onSuccess: (_result, value) => {
      setDrafts((previous) => ({ ...previous, [value]: undefined }))
      invalidate(value)
      toast.success(m.template_reset_to_default())
    },
    onError: (error) => toast.error(toApiError(error).message),
  })

  const preview = useMutation({
    mutationFn: (value: string) =>
      rpc.admin.notifications.preview({ type, lang: value, ...draftFor(value) }),
  })

  const testSend = useMutation({
    mutationFn: (value: string) =>
      rpc.admin.notifications.testSend({ type, lang: value, ...draftFor(value) }),
  })

  async function confirmReset() {
    const confirmed = await prompt({
      title: m.reset_template(),
      description: m.reset_the_template_for_to_its_built_in({
        lang: lang.toUpperCase(),
        label: NOTIFICATION_LABELS[type],
      }),
      confirmText: m.reset(),
    })
    if (confirmed) reset.mutate(lang)
  }

  async function back() {
    const confirmed =
      !Object.values(drafts).some(Boolean) ||
      (await prompt({
        title: m.discard_changes(),
        description: m.this_template_has_unsaved_changes(),
        confirmText: m.discard(),
      }))
    if (confirmed) onBack()
  }

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (canWrite && !save.isPending) save.mutate(lang)
  }

  const previewData = preview.variables === lang ? preview.data : undefined
  const testData = testSend.variables === lang ? testSend.data : undefined

  return (
    <form className="flex max-w-2xl flex-col gap-3" onSubmit={submit} noValidate>
      <div className="flex items-center gap-2">
        <Heading level="h3">{m.edit_4({ label: NOTIFICATION_LABELS[type] })}</Heading>
        <Button
          type="button"
          size="small"
          variant="secondary"
          className="ms-auto"
          onClick={() => void back()}
        >
          {m.back()}
        </Button>
      </div>

      <Tabs value={lang} onValueChange={(value) => setLang(value)}>
        {languages.length > 1 ? (
          <TabsList aria-label={m.template_language()}>
            {languages.map((value) => (
              <TabsTrigger key={value} value={value}>
                <LanguageLabel code={value} />
              </TabsTrigger>
            ))}
          </TabsList>
        ) : null}
        {languages.map((value) => (
          <TabsContent key={value} value={value} className="flex flex-col gap-3">
            {hasOwnTexts(value) || customized.includes(value) ? null : (
              <Alert variant="info">
                {m.template_not_translated({ language: languageName(value) })}
              </Alert>
            )}
            <div className="flex flex-col gap-1">
              <Label htmlFor={`subject-${value}`}>
                {m.subject_2({ value: value.toUpperCase() })}
              </Label>
              <Input
                id={`subject-${value}`}
                maxLength={100_000}
                dir="auto"
                value={draftFor(value).subject}
                disabled={!canWrite}
                onChange={(event) => patch(value, { subject: event.target.value })}
              />
            </div>
            <div className="flex flex-col gap-1">
              <Label htmlFor={`html-${value}`}>{m.html({ value: value.toUpperCase() })}</Label>
              <Textarea
                id={`html-${value}`}
                maxLength={100_000}
                className="min-h-64 font-mono text-sm"
                value={draftFor(value).html}
                disabled={!canWrite}
                onChange={(event) => patch(value, { html: event.target.value })}
              />
            </div>
          </TabsContent>
        ))}
      </Tabs>

      <div className="flex flex-col gap-1">
        <Text size="small" weight="plus">
          {m.available_variables()}
        </Text>
        <Text size="small" className="font-mono">
          {(variables[lang] ?? []).map((name) => `{{${name}}}`).join(" ")}
        </Text>
      </div>

      <div className="flex flex-wrap items-center gap-2">
        <Button
          type="button"
          variant="secondary"
          size="small"
          isLoading={preview.isPending}
          onClick={() => preview.mutate(lang)}
        >
          {m.preview()}
        </Button>
        {canWrite ? (
          <>
            <Button type="submit" size="small" isLoading={save.isPending}>
              {m.save()}
            </Button>
            <Button
              type="button"
              variant="secondary"
              size="small"
              isLoading={reset.isPending}
              onClick={() => void confirmReset()}
            >
              {m.reset_to_default()}
            </Button>
            <Button
              type="button"
              variant="secondary"
              size="small"
              isLoading={testSend.isPending}
              onClick={() => testSend.mutate(lang)}
            >
              {m.send_test_to_me()}
            </Button>
          </>
        ) : (
          <Hint>{m.you_have_read_only_access_to_notification_templates()}</Hint>
        )}
      </div>

      {[save, preview, testSend].map(({ error, variables: failed }, index) =>
        error && failed === lang ? (
          // biome-ignore lint/suspicious/noArrayIndexKey: fixed list of three actions
          <Alert key={index} variant="error" role="alert">
            {toApiError(error).message}
          </Alert>
        ) : null,
      )}
      {testData ? <TestSendResult status={testData.status} error={testData.error} /> : null}

      {previewData ? <TemplatePreview {...previewData} /> : null}
    </form>
  )
}
