import { toSlug } from "@openmers/contract/slug"
import { Hint, Input, Label } from "@openmers/ui"
import { m } from "../paraglide/messages.js"

/**
 * The last part of an address in one language. What is typed becomes a proper one on leaving the
 * field, by the rule the server uses; left empty, the server takes the one shown from the name.
 */
export function SlugField({
  lang,
  value,
  name,
  onChange,
}: {
  lang: string
  value: string
  /** Title or name it comes from while it is empty. */
  name: string
  onChange: (slug: string) => void
}) {
  const id = `slug-${lang}`
  return (
    <div className="flex flex-col gap-1">
      <Label htmlFor={id}>{m.address_ending()}</Label>
      <Input
        id={id}
        value={value}
        maxLength={200}
        placeholder={toSlug(name, lang)}
        aria-describedby={`${id}-hint`}
        onChange={(event) => onChange(event.target.value)}
        onBlur={() => {
          const slug = toSlug(value, lang)
          if (slug !== value) onChange(slug)
        }}
      />
      <Hint id={`${id}-hint`}>{m.address_ending_hint()}</Hint>
    </div>
  )
}
