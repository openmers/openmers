import { CodeEditor, Label, Text } from "@openmers/ui"
import { m } from "../../paraglide/messages.js"

/** The HTML of a document and the variables it can use. */
export function HtmlFields({
  html,
  variables,
  disabled,
  onChange,
}: {
  html: string
  variables: string[]
  disabled: boolean
  onChange: (html: string) => void
}) {
  // The document's own words come last: they follow the order's language by themselves.
  const words = variables.filter((name) => name.startsWith("label"))
  const rest = variables.filter((name) => !name.startsWith("label"))
  const list = (names: string[]) => names.map((name) => `{{${name}}}`).join(" ")
  return (
    <div className="flex flex-col gap-3">
      <div className="flex flex-col gap-1">
        <Label htmlFor="document-html">HTML</Label>
        <CodeEditor
          id="document-html"
          language="html"
          maxLength={100_000}
          className="min-h-128"
          value={html}
          disabled={disabled}
          onChange={onChange}
        />
      </div>
      <Text size="small" weight="plus">
        {m.available_variables()}
      </Text>
      <Text size="small" className="font-mono" dir="ltr">
        {list(rest)}
      </Text>
      <Text size="small" weight="plus">
        {m.document_words()}
      </Text>
      <Text size="small" className="font-mono" dir="ltr">
        {list(words)}
      </Text>
    </div>
  )
}
