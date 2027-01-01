import { cn, Input, Popover, PopoverContent, PopoverTrigger } from "@openmers/ui"
import {
  Check,
  ChevronLeft,
  ChevronRight,
  ChevronsUpDown,
  type LucideIcon,
} from "@openmers/ui/icons"
import { type KeyboardEvent, type ReactNode, useId, useState } from "react"
import { m } from "../paraglide/messages.js"

export type TypeOption = { id: string; label: string; note?: string; icon: LucideIcon }
/** An entry that opens a list of its own, such as the measurements. */
export type TypeFolder = Omit<TypeOption, "id"> & { inside: TypeOption[] }
export type TypeGroup = { title: string; options: (TypeOption | TypeFolder)[] }

const isFolder = (option: TypeOption | TypeFolder): option is TypeFolder => "inside" in option
const has = (option: { label: string; note?: string }, text: string) =>
  `${option.label} ${option.note ?? ""}`.toLocaleLowerCase().includes(text)

/** Chooses what kind of field it is: grouped, with an icon each, found by typing. */
export function TypePicker({
  id,
  labelledBy,
  groups,
  value,
  disabled = false,
  start,
  onChange,
}: {
  id: string
  labelledBy: string
  groups: TypeGroup[]
  value: string
  disabled?: boolean
  /** Inside the field, before the type. */
  start?: ReactNode
  onChange: (id: string) => void
}) {
  const [open, setOpen] = useState(false)
  const [text, setText] = useState("")
  const [folder, setFolder] = useState<TypeFolder | null>(null)
  const [active, setActive] = useState(0)
  const listId = useId()
  const every = groups.flatMap(({ options }) =>
    options.flatMap((option) => (isFolder(option) ? option.inside : [option])),
  )
  const chosen = every.find((option) => option.id === value)
  const typed = text.trim().toLocaleLowerCase()
  const shown: TypeGroup[] = folder
    ? [{ title: "", options: folder.inside.filter((option) => has(option, typed)) }]
    : typed
      ? [
          {
            title: "",
            // the same type may stand in two groups
            options: [...new Map(every.map((option) => [option.id, option])).values()].filter(
              (option) => has(option, typed),
            ),
          },
        ]
      : groups
  const rows = shown.flatMap((group) => group.options)
  const index = Math.min(active, rows.length - 1)

  function look(next: TypeFolder | null) {
    setFolder(next)
    setText("")
    setActive(0)
  }
  function change(next: boolean) {
    look(null)
    setOpen(next)
  }
  function pick(option: TypeOption | TypeFolder | undefined) {
    if (!option) return
    if (isFolder(option)) return look(option)
    onChange(option.id)
    change(false)
  }
  function onKeyDown(event: KeyboardEvent) {
    if (event.key === "ArrowDown" || event.key === "ArrowUp") {
      event.preventDefault()
      const step = event.key === "ArrowDown" ? 1 : -1
      const next = (index + step + rows.length) % Math.max(rows.length, 1)
      setActive(next)
      document.getElementById(`${listId}-${next}`)?.scrollIntoView?.({ block: "nearest" })
    } else if (event.key === "Enter") {
      event.preventDefault()
      pick(rows[index])
    } else if (folder && event.key === "Backspace" && text === "") look(null)
  }

  const line = (option: TypeOption | TypeFolder, position: number) => {
    const { icon: Icon, label, note } = option
    const selected = !isFolder(option) && option.id === value
    return (
      <button
        key={isFolder(option) ? label : option.id}
        id={`${listId}-${position}`}
        type="button"
        role="option"
        tabIndex={-1}
        aria-selected={selected}
        className={cn(
          "squircle flex min-h-8 w-full cursor-pointer items-center gap-2.5 rounded-(--radius-item) px-2 py-1 text-start text-sm",
          position === index && "bg-accent",
        )}
        onMouseEnter={() => setActive(position)}
        onClick={() => pick(option)}
      >
        <Icon aria-hidden className="size-4 shrink-0 text-muted-foreground" />
        <span className="min-w-0 flex-1 break-words">
          {label}
          {note ? <span className="text-muted-foreground"> ({note})</span> : null}
        </span>
        {isFolder(option) ? <ChevronRight aria-hidden className="size-4 shrink-0" /> : null}
        {selected ? <Check aria-hidden className="size-4 shrink-0" /> : null}
      </button>
    )
  }

  let position = 0
  return (
    // modal: inside a sheet the list could not be scrolled otherwise
    <Popover modal open={open} onOpenChange={change}>
      <div
        className={cn(
          "squircle flex min-h-8 items-center rounded-(--radius-control) bg-background shadow-(--elevation-input) has-data-open:shadow-(--elevation-input-focus) has-focus-visible:shadow-(--elevation-input-focus) dark:bg-card",
          disabled && "bg-muted",
        )}
      >
        {start}
        <PopoverTrigger asChild>
          <button
            id={id}
            type="button"
            role="combobox"
            aria-expanded={open}
            aria-controls={open ? listId : undefined}
            aria-labelledby={`${labelledBy} ${id}`}
            disabled={disabled}
            className="flex min-h-8 min-w-0 flex-1 cursor-pointer items-center gap-2 px-2.5 text-start text-sm outline-none disabled:cursor-not-allowed disabled:text-disabled-foreground"
          >
            {chosen ? (
              <chosen.icon aria-hidden className="size-4 shrink-0 text-muted-foreground" />
            ) : null}
            <span className="min-w-0 flex-1 truncate">{chosen?.label ?? m.select_a_type()}</span>
            <ChevronsUpDown aria-hidden className="size-4 shrink-0 text-muted-foreground" />
          </button>
        </PopoverTrigger>
      </div>
      <PopoverContent aria-labelledby={labelledBy} className="w-80 overflow-hidden p-1">
        <Input
          type="search"
          role="combobox"
          autoComplete="off"
          aria-expanded
          aria-controls={listId}
          aria-activedescendant={rows.length > 0 ? `${listId}-${index}` : undefined}
          aria-label={m.search_types()}
          placeholder={m.search_types()}
          value={text}
          onKeyDown={onKeyDown}
          onChange={(event) => {
            setText(event.target.value)
            setActive(0)
          }}
        />
        {folder ? (
          <button
            type="button"
            className="mt-1 flex min-h-8 w-full cursor-pointer items-center gap-2 rounded-(--radius-item) px-2 text-start font-medium text-sm outline-ring hover:bg-accent focus-visible:outline-2"
            onClick={() => look(null)}
          >
            <ChevronLeft aria-hidden className="size-4" />
            {folder.label}
          </button>
        ) : null}
        <div
          id={listId}
          role="listbox"
          aria-labelledby={labelledBy}
          className="mt-1 max-h-96 overflow-y-auto"
        >
          {shown.map((group) => (
            // biome-ignore lint/a11y/useSemanticElements: a group of a list box
            <div key={group.title} role="group" aria-label={group.title || undefined}>
              {group.title ? (
                <div className="px-2 pt-2 pb-1 font-medium text-muted-foreground text-xs">
                  {group.title}
                </div>
              ) : null}
              {group.options.map((option) => line(option, position++))}
            </div>
          ))}
          {rows.length === 0 ? (
            <p className="px-2 py-1.5 text-muted-foreground text-sm">{m.nothing_found()}</p>
          ) : null}
        </div>
      </PopoverContent>
    </Popover>
  )
}
