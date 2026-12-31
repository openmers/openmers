import { Badge, Button, Hint, Input, Label } from "@openmers/ui"
import { Plus } from "@openmers/ui/icons"
import { useState } from "react"
import { m } from "../paraglide/messages.js"

/** Labels the shop gives a record; several at once with commas. */
export function TagsField({
  id,
  value,
  offers = [],
  hint,
  onChange,
}: {
  id: string
  value: string[]
  /** Offered while typing: what other records use. */
  offers?: string[]
  hint?: string
  onChange: (tags: string[]) => void
}) {
  const [text, setText] = useState("")
  function add() {
    const next = text.split(",").flatMap((item) => item.trim() || [])
    onChange([...new Set([...value, ...next])])
    setText("")
  }
  return (
    <div className="flex flex-col gap-2">
      <Label htmlFor={id}>{m.tags()}</Label>
      <div className="flex gap-2">
        <Input
          id={id}
          list={`${id}-offers`}
          maxLength={100}
          value={text}
          onChange={(event) => setText(event.target.value)}
          onKeyDown={(event) => {
            if (event.key !== "Enter") return
            event.preventDefault()
            add()
          }}
        />
        <datalist id={`${id}-offers`}>
          {offers.map((item) => (
            <option key={item} value={item} />
          ))}
        </datalist>
        <Button type="button" variant="secondary" disabled={!text.trim()} onClick={add}>
          <Plus aria-hidden />
          {m.add_2()}
        </Button>
      </div>
      {hint ? <Hint>{hint}</Hint> : null}
      {value.length > 0 ? (
        <ul className="flex flex-wrap gap-2">
          {value.map((item) => (
            <li key={item} className="flex items-center gap-1">
              <Badge>{item}</Badge>
              <Button
                type="button"
                size="small"
                variant="transparent"
                aria-label={m.remove_tag_3({ item })}
                onClick={() => onChange(value.filter((other) => other !== item))}
              >
                ×
              </Button>
            </li>
          ))}
        </ul>
      ) : null}
    </div>
  )
}
