import { Alert, Button, Input, Label, Tabs, TabsContent, TabsList, TabsTrigger } from "@openmers/ui"
import { type FormEvent, type ReactNode, useState } from "react"
import { HtmlEditor } from "../../components/HtmlEditor"
import { SettingsPage } from "../../components/SettingsPage"
import { useUnsavedGuard } from "../../lib/useUnsavedGuard"
import { m } from "../../paraglide/messages.js"
import { DocumentPreview } from "./DocumentPreview"
import { PickListFields } from "./PickListFields"
import type { DocumentTemplate, PickListField } from "./templateNames"

export type TemplateDraft = { name: string; html: string; fields: PickListField[] }

/** A document as it prints, and what makes it: HTML, or the columns of the pick list. */
export function DocumentTemplateForm({
  title,
  hint,
  action,
  start,
  variables,
  named,
  isNew = false,
  readOnly = false,
  saving,
  error,
  onSave,
}: {
  title: string
  hint?: string
  action?: ReactNode
  start: Pick<DocumentTemplate, "html" | "fields"> & { name: string }
  variables: string[]
  /** One of the shop's own has a name to change. */
  named: boolean
  isNew?: boolean
  readOnly?: boolean
  saving: boolean
  error?: string
  onSave: (draft: TemplateDraft, saved: () => void) => void
}) {
  const [draft, setDraft] = useState<TemplateDraft>({
    name: start.name,
    html: start.html ?? "",
    fields: start.fields ?? [],
  })
  const [dirty, setDirty] = useState(false)
  useUnsavedGuard(dirty, m.this_document_has_unsaved_changes())
  const isList = start.fields !== null
  function change(part: Partial<TemplateDraft>) {
    setDraft((current) => ({ ...current, ...part }))
    setDirty(true)
  }
  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    onSave(draft, () => setDirty(false))
  }
  const preview = (
    <DocumentPreview content={isList ? { fields: draft.fields } : { html: draft.html }} />
  )
  return (
    <SettingsPage wide title={title} hint={hint} action={action}>
      <form className="flex flex-col gap-4" onSubmit={submit}>
        {named ? (
          <div className="flex max-w-lg flex-col gap-1">
            <Label htmlFor="document-name">{m.name()}</Label>
            <Input
              id="document-name"
              required
              maxLength={100}
              value={draft.name}
              disabled={readOnly}
              onChange={(event) => change({ name: event.target.value })}
            />
          </div>
        ) : null}
        {isList ? (
          <div className="grid items-start gap-4 lg:grid-cols-3">
            <PickListFields
              fields={draft.fields}
              disabled={readOnly}
              onChange={(fields) => change({ fields })}
            />
            <div className="lg:col-span-2">{preview}</div>
          </div>
        ) : (
          <Tabs defaultValue={draft.html ? "preview" : "code"} className="flex flex-col gap-3">
            <TabsList aria-label={m.preview_or_edit()}>
              <TabsTrigger value="preview">{m.preview()}</TabsTrigger>
              <TabsTrigger value="code">{m.edit()}</TabsTrigger>
            </TabsList>
            <TabsContent value="preview">{preview}</TabsContent>
            <TabsContent value="code">
              <div className="flex flex-col gap-1">
                <Label htmlFor="document-html">HTML</Label>
                <HtmlEditor
                  id="document-html"
                  value={draft.html}
                  variables={variables}
                  disabled={readOnly}
                  onChange={(html) => change({ html })}
                />
              </div>
            </TabsContent>
          </Tabs>
        )}
        {error ? <Alert variant="error">{error}</Alert> : null}
        {readOnly ? null : (
          <Button
            type="submit"
            size="small"
            className="self-end"
            disabled={!dirty && !isNew}
            isLoading={saving}
          >
            {isNew ? m.create() : m.save()}
          </Button>
        )}
      </form>
    </SettingsPage>
  )
}
