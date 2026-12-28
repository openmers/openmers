import { CodeEditor } from "@openmers/ui"
import { useRef } from "react"
import { m } from "../paraglide/messages.js"
import { type Variable, VariableList } from "./VariableList"

const LIST = "#each "

/** The names as they stand in the code, under what they are for. */
function sorted(names: readonly string[]): Variable[] {
  const section = (name: string) => {
    if (name.startsWith(LIST)) return m.lists_in_the_text()
    // A document's own words follow the order's language by themselves.
    return name.startsWith("label.") ? m.document_words() : m.fields()
  }
  const all = names.map((name) => ({ name, label: name.replace(LIST, ""), section: section(name) }))
  const isWord = (item: Variable) => item.section === m.document_words()
  return [...all.filter((item) => !isWord(item)), ...all.filter(isWord)]
}

/** Types over the selection as a person would, so that undo takes it back. */
function typeInto(field: HTMLTextAreaElement, text: string) {
  field.focus()
  if (document.execCommand?.("insertText", false, text)) return
  field.setRangeText(text, field.selectionStart, field.selectionEnd, "end")
  field.dispatchEvent(new Event("input", { bubbles: true }))
}

/** The HTML of a mail or document, with the variables it can use beside it. */
export function HtmlEditor({
  id,
  value,
  variables,
  disabled,
  onChange,
}: {
  id: string
  value: string
  variables: readonly string[]
  disabled: boolean
  onChange: (html: string) => void
}) {
  const field = useRef<HTMLTextAreaElement>(null)
  function insert(name: string) {
    const text = name.startsWith(LIST) ? `{{${name}}}\n{{/each}}` : `{{${name}}}`
    if (field.current) typeInto(field.current, text)
  }
  return (
    <div className="@container">
      <div className="flex flex-col gap-3 @2xl:flex-row @2xl:items-start">
        <CodeEditor
          ref={field}
          id={id}
          language="html"
          maxLength={100_000}
          className="min-h-128 flex-1"
          value={value}
          disabled={disabled}
          onChange={onChange}
        />
        {disabled ? null : (
          <VariableList
            variables={sorted(variables)}
            hint={m.click_to_add_at_the_cursor()}
            onPick={insert}
          />
        )}
      </div>
    </div>
  )
}
