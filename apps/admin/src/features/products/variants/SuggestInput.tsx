import { cn, Input } from "@openmers/ui"
import { Plus } from "@openmers/ui/icons"
import { type KeyboardEvent, type Ref, useId, useState } from "react"
import { lower } from "../../../lib/text"
import { m } from "../../../paraglide/messages.js"

const SHOWN = 8

/** A short text that offers what was written before; anything else can be written too. */
export function SuggestInput({
  ref,
  id,
  label,
  offers,
  search = false,
  className,
  onPick,
  onEmptyEnter,
  onEmptyBackspace,
}: {
  ref?: Ref<HTMLInputElement>
  id: string
  /** Its name and what stands in it while it is empty. */
  label: string
  offers: readonly string[]
  search?: boolean
  className?: string
  onPick: (text: string) => void
  onEmptyEnter?: () => void
  onEmptyBackspace?: () => void
}) {
  const [text, setText] = useState("")
  const [open, setOpen] = useState(false)
  const [active, setActive] = useState(-1)
  const listId = useId()
  const typed = text.trim()
  const known = offers.find((offer) => lower(offer) === lower(typed))
  const found = offers.filter((offer) => lower(offer).includes(lower(typed))).slice(0, SHOWN)
  const rows = [
    ...found.map((name) => ({ name, label: name, isNew: false })),
    ...(typed && !known
      ? [{ name: typed, label: m.add_option_value({ name: typed }), isNew: true }]
      : []),
  ]
  const shown = open && rows.length > 0

  function pick(name: string) {
    setText("")
    setActive(-1)
    onPick(name)
  }
  function onKeyDown(event: KeyboardEvent) {
    if (event.key === "ArrowDown" || event.key === "ArrowUp") {
      event.preventDefault()
      setOpen(true)
      if (rows.length === 0) return
      const from = active < 0 && event.key === "ArrowUp" ? 0 : active
      setActive((from + (event.key === "ArrowDown" ? 1 : -1) + rows.length) % rows.length)
    } else if (event.key === "Enter") {
      event.preventDefault()
      const row = rows[active]
      if (shown && row) pick(row.name)
      // what is known is written the way it was before
      else if (typed) pick(known ?? typed)
      else onEmptyEnter?.()
    } else if (event.key === "Escape" && shown) {
      event.stopPropagation()
      setOpen(false)
    } else if (event.key === "Backspace" && text === "") onEmptyBackspace?.()
  }

  return (
    <div className="relative">
      <Input
        ref={ref}
        id={id}
        size="small"
        type={search ? "search" : "text"}
        role="combobox"
        autoComplete="off"
        aria-label={label}
        placeholder={label}
        aria-expanded={shown}
        aria-controls={shown ? listId : undefined}
        aria-activedescendant={shown && active >= 0 ? `${listId}-${active}` : undefined}
        maxLength={2000}
        className={className}
        value={text}
        onFocus={() => setOpen(true)}
        // a word left without Enter is not lost
        onBlur={() => {
          setOpen(false)
          if (typed) pick(known ?? typed)
        }}
        onKeyDown={onKeyDown}
        onChange={(event) => {
          const next = event.target.value
          setActive(-1)
          setOpen(true)
          // a comma ends a value, unless it is inside quotes
          const ended = !search && next.endsWith(",") && (next.match(/"/g)?.length ?? 0) % 2 === 0
          if (ended && next.trim() !== ",") pick(next)
          else setText(next)
        }}
      />
      {shown ? (
        <div
          id={listId}
          role="listbox"
          aria-label={label}
          className="squircle absolute start-0 top-full z-20 mt-1 flex w-60 animate-in flex-col rounded-(--radius-popover) bg-popover p-1 text-popover-foreground shadow-(--elevation-popover) duration-150 fade-in-0"
        >
          {rows.map((row, at) => (
            <button
              key={row.label}
              id={`${listId}-${at}`}
              type="button"
              role="option"
              tabIndex={-1}
              aria-selected={at === active}
              className={cn(
                "squircle flex min-h-8 w-full cursor-pointer items-center gap-2 rounded-(--radius-item) px-2 py-1 text-start text-sm",
                at === active && "bg-accent",
              )}
              onMouseEnter={() => setActive(at)}
              // the field keeps the focus, so leaving it adds nothing
              onPointerDown={(event) => event.preventDefault()}
              onMouseDown={(event) => event.preventDefault()}
              onClick={() => pick(row.name)}
            >
              {row.isNew ? <Plus aria-hidden className="size-4 text-muted-foreground" /> : null}
              <span className="min-w-0 flex-1 break-words">{row.label}</span>
            </button>
          ))}
        </div>
      ) : null}
    </div>
  )
}
