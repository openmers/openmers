import { toSlug } from "@openmers/contract/slug"
import { Hint, Input, Label } from "@openmers/ui"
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

type Slugs = ReturnType<typeof useSlugs>
type SlugItem = { lang: string; name: string; slug: string }

/** What the address ends with: what was written, or what the name makes of it. */
export const shownSlug = (slugs: Slugs, { lang, name, slug }: SlugItem) =>
  slugs.isEdited(lang) ? slug : slug || toSlug(name, lang)

/** The last part of an address. What is typed becomes a proper slug on leaving; an emptied one follows the name again. */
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
      <Input
        id={id}
        before={before}
        value={shownSlug(slugs, item)}
        maxLength={200}
        aria-describedby={`${id}-hint`}
        onChange={(event) => {
          slugs.setEdited(item.lang, true)
          onChange(event.target.value)
        }}
        onBlur={() => {
          const slug = toSlug(item.slug, item.lang)
          if (slug !== item.slug) onChange(slug)
          if (!slug) slugs.setEdited(item.lang, false)
        }}
      />
      <Hint id={`${id}-hint`}>
        <span className="block break-all" dir="ltr">
          {address}
        </span>
        {m.slug_hint()}
      </Hint>
    </div>
  )
}
