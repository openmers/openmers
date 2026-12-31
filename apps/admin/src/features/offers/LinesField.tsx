import { Hint, Label, Textarea } from "@openmers/ui"
import { useId, useState } from "react"

const lines = (text: string) => text.split(/[\n,]/).flatMap((line) => line.trim() || [])

/** A list typed one per line, or with commas. */
export function LinesField({
  label,
  hint,
  value,
  onChange,
}: {
  label: string
  hint?: string
  value: string[]
  onChange: (value: string[]) => void
}) {
  const id = useId()
  const [text, setText] = useState(value.join("\n"))
  const [shown, setShown] = useState(value)
  // the assistant changed it meanwhile
  if (shown !== value) {
    setShown(value)
    if (value.join() !== lines(text).join()) setText(value.join("\n"))
  }
  return (
    <div className="flex flex-col gap-1">
      <Label htmlFor={id}>{label}</Label>
      <Textarea
        id={id}
        rows={2}
        value={text}
        onChange={(event) => {
          setText(event.target.value)
          onChange(lines(event.target.value))
        }}
      />
      {hint ? <Hint>{hint}</Hint> : null}
    </div>
  )
}
