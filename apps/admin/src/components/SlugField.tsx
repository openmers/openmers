import { toSlug } from "@openmers/contract/slug"
import { Button, Hint, Input, Label } from "@openmers/ui"
import { Pencil } from "@openmers/ui/icons"
import { type ChangeEvent, useState } from "react"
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

type Slugs = ReturnType<typeof useSlugs>
type SlugItem = { lang: string; name: string; slug: string }

/** What the address ends with: what was written, or what the name makes of it. */
export const shownSlug = (slugs: Slugs, { lang, name, slug }: SlugItem) =>
  slugs.isEdited(lang) ? slug : slug || toSlug(name, lang)

/** What is typed becomes a proper slug on leaving the field; an emptied one follows the name again. */
const slugInput = (slugs: Slugs, item: SlugItem, onChange: (slug: string) => void) => ({
  id: `slug-${item.lang}`,
  value: shownSlug(slugs, item),
  maxLength: 200,
  "aria-describedby": `slug-${item.lang}-hint`,
  onChange: (event: ChangeEvent<HTMLInputElement>) => {
    slugs.setEdited(item.lang, true)
    onChange(event.target.value)
  },
  onBlur: () => {
    const slug = toSlug(item.slug, item.lang)
    if (slug !== item.slug) onChange(slug)
    if (!slug) slugs.setEdited(item.lang, false)
  },
})

/** The last part of an address, for a place that is opened to change it. */
export function SlugInput({
  item,
  slugs,
  before,
  address,
  onChange,
}: {
  item: SlugItem
  slugs: Slugs
  /** What the address has before it: `products/`. */
  before: string
  /** The whole address as it stands. */
  address: string
  onChange: (slug: string) => void
}) {
  const id = `slug-${item.lang}`
  return (
    <div className="flex flex-col gap-1">
      <Label htmlFor={id}>{m.address_ending()}</Label>
      <Input before={before} {...slugInput(slugs, item, onChange)} />
      <Hint id={`${id}-hint`}>
        <span className="block break-all" dir="ltr">
          {address}
        </span>
        {m.slug_hint()}
      </Hint>
    </div>
  )
}

/** The last part of an address in one language, locked until "Edit" and again on leaving it. */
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
  slugs: Slugs
  onChange: (slug: string) => void
}) {
  const id = `slug-${lang}`
  const [open, setOpen] = useState(false)
  const field = slugInput(slugs, { lang, name, slug: value }, onChange)
  return (
    <div className="flex flex-col gap-1">
      <Label htmlFor={id}>{m.address_ending()}</Label>
      <div className="flex items-center gap-2">
        <div className="min-w-0 flex-1">
          <Input
            // a new field on "Edit", so it takes the focus
            key={String(open)}
            {...field}
            disabled={!open}
            autoFocus={open}
            onBlur={() => {
              field.onBlur()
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
