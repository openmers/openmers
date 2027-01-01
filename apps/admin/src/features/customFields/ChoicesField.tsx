import { Button, IconButton, Input, Label } from "@openmers/ui"
import { Plus, X } from "@openmers/ui/icons"
import { flushSync } from "react-dom"
import { m } from "../../paraglide/messages.js"

/** The values a buyer or your team can choose from, one line each. Enter goes on with the next. */
export function ChoicesField({
  id = "field-choice",
  value,
  onChange,
}: {
  id?: string
  value: string[]
  onChange: (value: string[]) => void
}) {
  const insert = (index: number) => {
    // the line has to be there at once: the next key may already be on its way
    flushSync(() => onChange(value.toSpliced(index, 0, "")))
    document.getElementById(`${id}-${index}`)?.focus()
  }
  return (
    <div className="flex flex-col gap-2">
      <Label htmlFor={`${id}-0`}>{m.choices_2()}</Label>
      {value.map((choice, index) => (
        // biome-ignore lint/suspicious/noArrayIndexKey: lines are controlled and have no other identity
        <div key={index} className="flex items-center gap-2">
          <div className="min-w-0 flex-1">
            <Input
              id={`${id}-${index}`}
              aria-label={m.choice_n({ index: index + 1 })}
              maxLength={200}
              value={choice}
              onChange={(event) => onChange(value.with(index, event.target.value))}
              onPaste={(event) => {
                const lines = event.clipboardData
                  .getData("text")
                  .split("\n")
                  .flatMap((line) => line.trim() || [])
                if (lines.length < 2) return
                event.preventDefault()
                onChange(value.toSpliced(index, choice === "" ? 1 : 0, ...lines))
              }}
              onKeyDown={(event) => {
                if (event.key !== "Enter") return
                event.preventDefault()
                if (choice.trim() !== "") insert(index + 1)
              }}
            />
          </div>
          <IconButton
            type="button"
            variant="transparent"
            aria-label={m.remove_choice({ index: index + 1 })}
            disabled={value.length === 1}
            onClick={() => onChange(value.toSpliced(index, 1))}
          >
            <X />
          </IconButton>
        </div>
      ))}
      <Button
        type="button"
        size="small"
        variant="secondary"
        className="self-start"
        onClick={() => insert(value.length)}
      >
        <Plus aria-hidden />
        {m.add_choice()}
      </Button>
    </div>
  )
}
