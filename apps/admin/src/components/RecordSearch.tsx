import { cn, Hint, Input, Popover, PopoverAnchor, PopoverContent, Skeleton } from "@openmers/ui"
import { keepPreviousData, useQuery } from "@tanstack/react-query"
import { type ComponentProps, type KeyboardEvent, useId, useRef, useState } from "react"
import { toApiError } from "../lib/apiError"
import type { NamedRecord } from "../lib/recordLookup"
import { useDebouncedValue } from "../lib/useDebouncedValue"
import { m } from "../paraglide/messages.js"
import { RecordImage } from "./RecordImage"

type Props<R extends NamedRecord> = {
  /** Names the kind of record in the query cache. */
  kind: string
  search: (text: string) => Promise<R[]>
  /** Ids left out of the list. */
  chosen?: readonly string[]
  empty?: string
  onPick: (record: R) => void
} & Pick<
  ComponentProps<typeof Input>,
  "id" | "placeholder" | "disabled" | "size" | "aria-label" | "aria-invalid"
>

/** Finds a record by name. The list floats over the page, so nothing below the field moves. */
export function RecordSearch<R extends NamedRecord>({
  kind,
  search,
  chosen = [],
  empty = m.nothing_found(),
  onPick,
  ...input
}: Props<R>) {
  const [q, setQ] = useState("")
  const [open, setOpen] = useState(false)
  const [active, setActive] = useState(0)
  const field = useRef<HTMLDivElement>(null)
  const listId = useId()
  const text = q.trim()
  const settled = useDebouncedValue(text, 150)
  // variants are only searched by text, so an empty field has nothing to say about them
  const asked = text !== "" || kind !== "variant"
  const found = useQuery({
    queryKey: ["record-search", kind, settled],
    queryFn: () => search(settled),
    // the first ones are there before the field is clicked
    enabled: (open || (settled === "" && asked)) && !input.disabled,
    staleTime: 30_000,
    placeholderData: keepPreviousData,
  })
  const waiting = found.isPlaceholderData || settled !== text
  // until the answer is there, those already known that have the text
  const rows = (found.data ?? []).filter(
    ({ id, name }) =>
      !chosen.includes(id) &&
      (!waiting || name.toLocaleLowerCase().includes(text.toLocaleLowerCase())),
  )
  const nothing = found.isSuccess && !waiting && rows.length === 0
  const shown = open && asked
  const index = Math.min(active, rows.length - 1)

  function pick(record: R) {
    onPick(record)
    setQ("")
    setOpen(false)
  }

  function onKeyDown(event: KeyboardEvent) {
    if (event.key === "ArrowDown" || event.key === "ArrowUp") {
      event.preventDefault()
      setOpen(true)
      const step = event.key === "ArrowDown" ? 1 : -1
      if (shown && rows.length > 0) setActive((index + step + rows.length) % rows.length)
    } else if (event.key === "Enter" && open) {
      // never sends the form around the field
      event.preventDefault()
      const record = rows[index]
      if (shown && record && !waiting) pick(record)
    } else if (event.key === "Tab") setOpen(false)
  }

  return (
    <Popover open={shown} onOpenChange={setOpen}>
      <PopoverAnchor asChild>
        <div ref={field}>
          <Input
            {...input}
            type="search"
            role="combobox"
            autoComplete="off"
            aria-autocomplete="list"
            aria-expanded={shown}
            aria-controls={shown ? listId : undefined}
            aria-activedescendant={shown && rows.length > 0 ? `${listId}-${index}` : undefined}
            value={q}
            onClick={() => setOpen(true)}
            onKeyDown={onKeyDown}
            onChange={(event) => {
              setQ(event.target.value)
              setActive(0)
              setOpen(true)
            }}
          />
        </div>
      </PopoverAnchor>
      <PopoverContent
        className="min-w-(--radix-popover-trigger-width) max-w-96"
        aria-label={input["aria-label"] ?? input.placeholder}
        // the field keeps the focus while the list is open
        onOpenAutoFocus={(event) => event.preventDefault()}
        onCloseAutoFocus={(event) => event.preventDefault()}
        onInteractOutside={(event) => {
          if (field.current?.contains(event.target as Node)) event.preventDefault()
        }}
      >
        {found.error ? (
          <Hint variant="error" className="px-2 py-1">
            {toApiError(found.error).message}
          </Hint>
        ) : nothing ? (
          <Hint className="px-2 py-1">{empty}</Hint>
        ) : rows.length === 0 ? (
          <div aria-hidden className="flex flex-col gap-2 p-2">
            <Skeleton className="h-5 w-3/4" />
            <Skeleton className="h-5 w-1/2" />
            <Skeleton className="h-5 w-2/3" />
          </div>
        ) : null}
        <div id={listId} role="listbox" aria-label={input["aria-label"] ?? input.placeholder}>
          {rows.map((record, position) => (
            <button
              key={record.id}
              id={`${listId}-${position}`}
              type="button"
              role="option"
              tabIndex={-1}
              aria-selected={position === index}
              onMouseDown={(event) => event.preventDefault()}
              onMouseEnter={() => setActive(position)}
              onClick={() => pick(record)}
              className={cn(
                "squircle flex min-h-8 w-full items-center gap-2 rounded-(--radius-item) px-2 py-1 text-start text-sm",
                position === index && "bg-accent",
              )}
            >
              {record.image === undefined ? null : <RecordImage url={record.image} />}
              <span className="min-w-0 break-words">{record.name || record.id}</span>
            </button>
          ))}
        </div>
      </PopoverContent>
    </Popover>
  )
}
