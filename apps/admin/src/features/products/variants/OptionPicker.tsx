import { cn, Input, Popover, PopoverContent, PopoverTrigger } from "@openmers/ui"
import { Check, ChevronsUpDown, Plus } from "@openmers/ui/icons"
import { type KeyboardEvent, useId, useState } from "react"
import { m } from "../../../paraglide/messages.js"

type Value = { code: string; name: string }

/** Chooses the value a new variant has for one option, or writes one the option does not have yet. */
export function OptionPicker({
  name,
  values,
  value,
  isTaken,
  open,
  onOpenChange,
  onPick,
  onAdd,
}: {
  /** The option's name. */
  name: string
  values: Value[]
  value: string | undefined
  /** A variant with this value is already there. */
  isTaken: (code: string) => boolean
  open: boolean
  onOpenChange: (open: boolean) => void
  onPick: (code: string) => void
  onAdd: (name: string) => void
}) {
  const [text, setText] = useState("")
  const [active, setActive] = useState(0)
  const listId = useId()
  const typed = text.trim()
  const lower = typed.toLocaleLowerCase()
  const found = values.filter((item) => item.name.toLocaleLowerCase().includes(lower))
  const known = values.some((item) => item.name.toLocaleLowerCase() === lower)
  const rows = [
    ...found.map(({ code, name }) => ({
      key: code,
      name,
      taken: isTaken(code),
      run: () => onPick(code),
    })),
    ...(typed && !known
      ? [
          {
            key: "",
            name: m.add_option_value({ name: typed }),
            taken: false,
            run: () => onAdd(typed),
          },
        ]
      : []),
  ]
  const index = Math.min(active, rows.length - 1)
  const chosen = values.find((item) => item.code === value)

  function change(next: boolean) {
    setText("")
    setActive(0)
    onOpenChange(next)
  }
  function run(row: (typeof rows)[number] | undefined) {
    if (!row || row.taken) return
    setText("")
    setActive(0)
    row.run()
  }
  function onKeyDown(event: KeyboardEvent) {
    if (event.key === "ArrowDown" || event.key === "ArrowUp") {
      event.preventDefault()
      const step = event.key === "ArrowDown" ? 1 : -1
      if (rows.length > 0) setActive((index + step + rows.length) % rows.length)
    } else if (event.key === "Enter") {
      event.preventDefault()
      run(rows[index])
    }
  }

  return (
    <Popover open={open} onOpenChange={change}>
      <PopoverTrigger asChild>
        <button
          type="button"
          className="inline-flex h-7 max-w-full cursor-pointer items-center gap-1.5 rounded-full bg-accent ps-3 pe-2 text-sm outline-none transition-colors duration-100 hover:bg-accent-active focus-visible:outline-2 focus-visible:outline-ring aria-expanded:bg-accent-active"
        >
          <span className={chosen ? "text-subtle" : "font-medium"}>{name}</span>
          {chosen ? <span className="truncate font-medium">{chosen.name}</span> : null}
          <ChevronsUpDown aria-hidden className="size-4 shrink-0 text-muted-foreground" />
        </button>
      </PopoverTrigger>
      <PopoverContent aria-label={name} className="w-72 p-1">
        <Input
          type="search"
          role="combobox"
          autoComplete="off"
          aria-expanded
          aria-controls={listId}
          aria-activedescendant={rows.length > 0 ? `${listId}-${index}` : undefined}
          aria-label={m.option_value_search({ name })}
          placeholder={m.option_value_search({ name })}
          maxLength={100}
          value={text}
          onKeyDown={onKeyDown}
          onChange={(event) => {
            setText(event.target.value)
            setActive(0)
          }}
        />
        <div
          id={listId}
          role="listbox"
          aria-label={name}
          className="mt-1 flex max-h-64 flex-col overflow-y-auto"
        >
          {rows.map((row, position) => (
            <button
              key={row.key}
              id={`${listId}-${position}`}
              type="button"
              role="option"
              tabIndex={-1}
              disabled={row.taken}
              aria-selected={row.key !== "" && row.key === value}
              className={cn(
                "squircle flex min-h-8 w-full cursor-pointer items-center gap-2 rounded-(--radius-item) px-2 py-1 text-start text-sm disabled:cursor-default disabled:text-disabled-foreground",
                position === index && !row.taken && "bg-accent",
              )}
              onMouseEnter={() => setActive(position)}
              onClick={() => run(row)}
            >
              <span className="flex size-4 shrink-0 items-center justify-center">
                {row.key === "" ? (
                  <Plus aria-hidden className="size-4" />
                ) : row.key === value ? (
                  <Check aria-hidden className="size-4" />
                ) : null}
              </span>
              <span className="min-w-0 flex-1 break-words">{row.name}</span>
              {row.taken ? <span className="text-xs">{m.already_there()}</span> : null}
            </button>
          ))}
        </div>
        {typed ? null : (
          <p className="px-2 pt-1 pb-1.5 text-muted-foreground text-xs">
            {m.option_value_new_hint()}
          </p>
        )}
      </PopoverContent>
    </Popover>
  )
}
