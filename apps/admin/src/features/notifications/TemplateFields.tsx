import { Input, Label, Text, Textarea } from "@openmers/ui"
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
        <Textarea
          id="template-html"
          maxLength={100_000}
          className="min-h-96 font-mono text-sm"
          value={html}
          disabled={disabled}
          onChange={(event) => onChange({ subject, html: event.target.value })}
        />
      </div>
      <div className="flex flex-col gap-1">
        <Text size="small" weight="plus">
          {m.available_variables()}
        </Text>
        <Text size="small" className="font-mono" dir="ltr">
          {variables.map((name) => `{{${name}}}`).join(" ")}
        </Text>
      </div>
    </div>
  )
}
