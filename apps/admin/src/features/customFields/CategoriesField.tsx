import { Button, Hint, IconButton, Input, Label } from "@openmers/ui"
import { Plus, X } from "@openmers/ui/icons"
import { useQuery } from "@tanstack/react-query"
import { useState } from "react"
import { rpc } from "../../lib/api"
import { usePermissions } from "../../lib/permissions"
import { m } from "../../paraglide/messages.js"

/** The product types and Google categories a field is for; those in use are offered below. */
export function CategoriesField({
  value,
  onChange,
}: {
  value: string[]
  onChange: (value: string[]) => void
}) {
  const [text, setText] = useState("")
  const used = useQuery({
    ...rpc.admin.products.labels.queryOptions(),
    enabled: usePermissions().can("products:read"),
  }).data
  const typed = text.trim()
  const offers = [...new Set([...(used?.types ?? []), ...(used?.categories ?? [])])]
    .filter(
      (offer) =>
        !value.includes(offer) && offer.toLocaleLowerCase().includes(typed.toLocaleLowerCase()),
    )
    .slice(0, 8)

  function add(name: string) {
    if (name) onChange([...new Set([...value, name])])
    setText("")
  }

  return (
    <div className="flex flex-col gap-2">
      <Label htmlFor="field-categories">{m.field_categories()}</Label>
      {value.length > 0 ? (
        <ul className="flex flex-wrap gap-1">
          {value.map((name) => (
            <li
              key={name}
              className="flex min-h-6 max-w-full items-center gap-1 rounded-(--radius-badge) bg-accent px-2 text-sm"
            >
              <span className="min-w-0 break-words">{name}</span>
              <IconButton
                type="button"
                size="small"
                variant="transparent"
                aria-label={m.remove_category({ name })}
                title={m.remove_category({ name })}
                onClick={() => onChange(value.filter((other) => other !== name))}
              >
                <X aria-hidden />
              </IconButton>
            </li>
          ))}
        </ul>
      ) : null}
      <div className="flex gap-2">
        <div className="min-w-0 flex-1">
          <Input
            id="field-categories"
            maxLength={200}
            aria-describedby="field-categories-hint"
            value={text}
            onChange={(event) => setText(event.target.value)}
            onKeyDown={(event) => {
              if (event.key !== "Enter") return
              event.preventDefault()
              add(typed)
            }}
          />
        </div>
        <Button type="button" variant="secondary" disabled={!typed} onClick={() => add(typed)}>
          <Plus aria-hidden />
          {m.add_2()}
        </Button>
      </div>
      {offers.length > 0 ? (
        <div className="flex flex-wrap gap-1">
          {offers.map((offer) => (
            <Button
              key={offer}
              type="button"
              size="small"
              variant="secondary"
              className="max-w-full"
              onClick={() => add(offer)}
            >
              <span className="truncate">{offer}</span>
            </Button>
          ))}
        </div>
      ) : null}
      <Hint id="field-categories-hint">{m.field_categories_hint()}</Hint>
    </div>
  )
}
