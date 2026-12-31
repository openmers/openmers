import { toSlug } from "@openmers/contract/slug"
import { Button, Hint, Input, Label } from "@openmers/ui"
import { Pencil } from "@openmers/ui/icons"
import { useState } from "react"
import { m } from "../paraglide/messages.js"

/**
 * Slugs follow the name until somebody edits them. While one follows, the form holds "" for it and
 * the server writes it from the name, with a number behind it when another record has it.
 */
export function useSlugs(items: readonly { lang: string; slug: string }[], names: string[]) {
  const [start] = useState(() =>
    items.map(({ lang, slug }, index) => ({ lang, slug, name: names[index] })),
  )
  const [edited, setEdited] = useState<string[]>([])
  return {
    isEdited: (lang: string) => edited.includes(lang),
    setEdited: (lang: string, on: boolean) =>
      setEdited((now) => [...now.filter((item) => item !== lang), ...(on ? [lang] : [])]),
    /** The slug that goes with a name being typed; the first name brings its own slug back. */
    follow(lang: string, name: string, slug: string) {
      if (edited.includes(lang)) return slug
      return start.find((item) => item.lang === lang && item.name === name)?.slug ?? ""
    },
  }
}

/**
 * The last part of an address in one language, locked until "Edit" and again on leaving it. What is
 * typed becomes a proper one by the rule the server uses; an emptied one follows the name again.
 */
export function SlugField({
  lang,
  value,
  name,
  slugs,
  onChange,
}: {
  lang: string
  value: string
  /** Title or name it follows. */
  name: string
  slugs: ReturnType<typeof useSlugs>
  onChange: (slug: string) => void
}) {
  const id = `slug-${lang}`
  const [open, setOpen] = useState(false)
  const edited = slugs.isEdited(lang)
  const shown = edited ? value : value || toSlug(name, lang)
  return (
    <div className="flex flex-col gap-1">
      <Label htmlFor={id}>{m.address_ending()}</Label>
      <div className="flex items-center gap-2">
        <div className="min-w-0 flex-1">
          <Input
            // a new field on "Edit", so it takes the focus
            key={String(open)}
            id={id}
            value={shown}
            maxLength={200}
            disabled={!open}
            autoFocus={open}
            aria-describedby={`${id}-hint`}
            onChange={(event) => {
              slugs.setEdited(lang, true)
              onChange(event.target.value)
            }}
            onBlur={() => {
              const slug = toSlug(value, lang)
              if (slug !== value) onChange(slug)
              if (!slug) slugs.setEdited(lang, false)
              setOpen(false)
            }}
          />
        </div>
        {open ? null : (
          <Button
            type="button"
            variant="secondary"
            aria-label={m.edit_address_ending()}
            onClick={() => setOpen(true)}
          >
            <Pencil aria-hidden />
            {m.edit()}
          </Button>
        )}
      </div>
      <Hint id={`${id}-hint`}>{m.address_ending_hint()}</Hint>
    </div>
  )
}
