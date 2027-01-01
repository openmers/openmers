import { Input } from "@openmers/ui"
import { X } from "@openmers/ui/icons"
import { useState } from "react"
import { m } from "../../../paraglide/messages.js"

const focus = (node: HTMLInputElement | null) => node?.focus()

/** One value of an option: a click writes it anew where it stands. */
export function ValueTag({
  name,
  onRename,
  onRemove,
}: {
  name: string
  onRename: (name: string) => void
  onRemove: () => void
}) {
  const [text, setText] = useState<string | null>(null)
  if (text !== null) {
    const end = () => {
      setText(null)
      if (text.trim() && text.trim() !== name) onRename(text.trim())
    }
    return (
      <div className="w-32">
        <Input
          ref={focus}
          size="small"
          className="rounded-full"
          aria-label={m.edit_2({ name })}
          maxLength={100}
          value={text}
          onChange={(event) => setText(event.target.value)}
          onBlur={end}
          onKeyDown={(event) => {
            if (event.key === "Enter") {
              event.preventDefault()
              end()
            } else if (event.key === "Escape") {
              event.stopPropagation()
              setText(null)
            }
          }}
        />
      </div>
    )
  }
  return (
    <span className="inline-flex h-7 max-w-full items-center rounded-full bg-accent text-sm">
      <button
        type="button"
        aria-label={m.edit_2({ name })}
        className="h-full min-w-0 cursor-pointer truncate rounded-full ps-3 pe-1 outline-ring focus-visible:outline-2"
        onClick={() => setText(name)}
      >
        {name}
      </button>
      <button
        type="button"
        aria-label={m.remove({ name })}
        className="me-1 cursor-pointer rounded-full p-1 text-muted-foreground outline-ring hover:text-foreground focus-visible:outline-2"
        onClick={onRemove}
      >
        <X aria-hidden className="size-3" />
      </button>
    </span>
  )
}
