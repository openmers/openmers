import { Input, Label } from "@openmers/ui"
import { HtmlEditor } from "../../components/HtmlEditor"
import { m } from "../../paraglide/messages.js"
import type { TemplateDraft } from "./notificationTypes"

/** Subject and HTML of a mail in one language, with the variables it can use. */
export function TemplateFields({
  lang,
  text,
  variables,
  disabled,
  onChange,
}: {
  lang: string
  text: TemplateDraft
  variables: string[]
  disabled: boolean
  onChange: (next: TemplateDraft) => void
}) {
  const { subject, html } = text
  const code = lang.toUpperCase()
  return (
    <div className="flex flex-col gap-3">
      <div className="flex flex-col gap-1">
        <Label htmlFor="template-subject">{m.subject_2({ value: code })}</Label>
        <Input
          id="template-subject"
          maxLength={100_000}
          dir="auto"
          value={subject}
          disabled={disabled}
          onChange={(event) => onChange({ subject: event.target.value, html })}
        />
      </div>
      <div className="flex flex-col gap-1">
        <Label htmlFor="template-html">{m.html({ value: code })}</Label>
        <HtmlEditor
          id="template-html"
          value={html}
          variables={variables}
          disabled={disabled}
          onChange={(next) => onChange({ subject, html: next })}
        />
      </div>
    </div>
  )
}
