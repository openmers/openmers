import {
  Button,
  Container,
  Heading,
  Hint,
  IconButton,
  Input,
  Popover,
  PopoverContent,
  PopoverTrigger,
  Text,
} from "@openmers/ui"
import { Plus, X } from "@openmers/ui/icons"
import { useState } from "react"
import { m } from "../paraglide/messages.js"

/** Tags of a record as small chips; the plus sign opens the field that adds one. */
export function TagsProperty({
  id,
  value,
  offers = [],
  inputLabel = m.add_tag(),
  placeholder,
  maxLength = 100,
  error,
  pending,
  readOnly,
  onAdd,
  onRemove,
}: {
  id: string
  value: string[]
  /** What other records use. */
  offers?: string[]
  inputLabel?: string
  placeholder?: string
  maxLength?: number
  error?: string | null
  pending?: boolean
  readOnly?: boolean
  /** Several at once when they were typed with commas. */
  onAdd: (tags: string[]) => void | Promise<void>
  onRemove: (tag: string) => void
}) {
  const [text, setText] = useState("")
  const typed = text.split(",").flatMap((item) => item.trim() || [])
  const last = (text.split(",").at(-1) ?? "").trim().toLocaleLowerCase()
  const shown = offers
    .filter((offer) => !value.includes(offer) && offer.toLocaleLowerCase().includes(last))
    .slice(0, 8)

  async function add(tags = typed) {
    if (tags.length === 0) return
    try {
      await onAdd(tags)
      setText("")
    } catch {
      // `error` says why; what was typed stays
    }
  }

  return (
    <Container className="flex flex-col gap-2">
      <div className="flex min-h-7 items-center justify-between gap-2">
        <Heading level="h3">{m.tags()}</Heading>
        {readOnly ? null : (
          <Popover>
            <PopoverTrigger asChild>
              <IconButton
                type="button"
                size="small"
                variant="transparent"
                aria-label={m.add_tag()}
                title={m.add_tag()}
              >
                <Plus aria-hidden />
              </IconButton>
            </PopoverTrigger>
            <PopoverContent align="end" className="flex w-72 flex-col gap-2 p-3">
              <div className="flex gap-2">
                <div className="min-w-0 flex-1">
                  <Input
                    id={id}
                    aria-label={inputLabel}
                    aria-invalid={error ? true : undefined}
                    aria-describedby={error ? `${id}-error` : undefined}
                    placeholder={placeholder}
                    maxLength={maxLength}
                    value={text}
                    onChange={(event) => setText(event.target.value)}
                    onKeyDown={(event) => {
                      if (event.key !== "Enter") return
                      event.preventDefault()
                      void add()
                    }}
                  />
                </div>
                <Button
                  type="button"
                  variant="secondary"
                  disabled={typed.length === 0 || pending}
                  onClick={() => void add()}
                >
                  {m.add_2()}
                </Button>
              </div>
              {error ? (
                <Hint id={`${id}-error`} variant="error" role="alert">
                  {error}
                </Hint>
              ) : null}
              {shown.length > 0 ? (
                <div className="flex flex-wrap gap-1">
                  {shown.map((offer) => (
                    <button
                      key={offer}
                      type="button"
                      className="max-w-full cursor-pointer truncate rounded-(--radius-badge) bg-accent px-2 py-0.5 text-sm outline-ring hover:bg-accent-active focus-visible:outline-2"
                      onClick={() => void add([offer])}
                    >
                      {offer}
                    </button>
                  ))}
                </div>
              ) : null}
            </PopoverContent>
          </Popover>
        )}
      </div>
      {value.length > 0 ? (
        <ul className="flex flex-wrap gap-1">
          {value.map((tag) => (
            <li
              key={tag}
              className="flex min-h-6 max-w-full items-center gap-1 rounded-(--radius-badge) bg-accent px-2 text-sm"
            >
              <span className="min-w-0 break-words">{tag}</span>
              {readOnly ? null : (
                <button
                  type="button"
                  aria-label={m.remove_tag_2({ tag })}
                  disabled={pending}
                  className="-me-1 cursor-pointer rounded-full p-0.5 text-muted-foreground outline-ring hover:text-foreground focus-visible:outline-2"
                  onClick={() => onRemove(tag)}
                >
                  <X aria-hidden className="size-3" />
                </button>
              )}
            </li>
          ))}
        </ul>
      ) : (
        <Text size="small" className="text-muted-foreground">
          {m.no_tags_yet()}
        </Text>
      )}
    </Container>
  )
}
