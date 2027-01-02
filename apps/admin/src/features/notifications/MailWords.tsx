import { Hint, Input, Label, Textarea } from "@openmers/ui"
import { useState } from "react"
import { m } from "../../paraglide/messages.js"
import { FIELD_LABELS } from "./mailFieldLabels"
import { joinMail, readSubject, rewrite, splitMail, writeSubject } from "./mailWords"
import type { TemplateDraft } from "./notificationTypes"

/** The sentences of a mail, one field each; its layout stays as it is. */
export function MailWords({
  text,
  disabled,
  onChange,
}: {
  text: TemplateDraft
  disabled: boolean
  onChange: (next: TemplateDraft) => void
}) {
  const { subject, html } = text
  const [parts, setParts] = useState(() => splitMail(html))
  // What these parts make; other HTML came from outside (reset, another language) and is read anew.
  const [made, setMade] = useState(html)
  if (html !== made) {
    setParts(splitMail(html))
    setMade(html)
  }
  const words = parts.flatMap(({ words }, index) => (words ? [{ ...words, index }] : []))

  function write(index: number, value: string) {
    const next = parts.map((part, at) => (at === index ? rewrite(part, value) : part))
    const html = joinMail(next)
    setParts(next)
    setMade(html)
    onChange({ subject, html })
  }

  return (
    <div className="flex flex-col gap-3">
      <div className="flex flex-col gap-1">
        <Label htmlFor="mail-subject">{m.mail_subject()}</Label>
        <Input
          id="mail-subject"
          maxLength={100_000}
          dir="auto"
          value={readSubject(subject)}
          disabled={disabled}
          onChange={(event) => onChange({ subject: writeSubject(event.target.value), html })}
        />
      </div>
      <div className="flex flex-col gap-2">
        <Label asChild>
          <span>{m.message()}</span>
        </Label>
        {words.map((item, order) => (
          <Textarea
            key={item.index}
            rows={1}
            dir="auto"
            className="field-sizing-content min-h-9 resize-none"
            aria-label={m.mail_text_n({ number: order + 1 })}
            value={item.text}
            disabled={disabled}
            onChange={(event) => write(item.index, event.target.value)}
          />
        ))}
      </div>
      <Hint>{m.mail_words_hint({ example: `{${FIELD_LABELS.customerName}}` })}</Hint>
      {words.some((item) => item.optional) ? <Hint>{m.mail_optional_hint()}</Hint> : null}
    </div>
  )
}
