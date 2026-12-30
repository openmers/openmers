import { Badge, Button, Input, Text } from "@openmers/ui"
import { type LucideIcon, Plus } from "@openmers/ui/icons"
import { useId, useState } from "react"
import { m } from "../paraglide/messages.js"

/** One value the text may hold; `section` is the title it stands under, a plus stands for no `icon`. */
export type Variable = { name: string; label: string; section?: string; icon?: LucideIcon }

/** Beside an editor: finds a variable, and a click puts it where the cursor is. */
export function VariableList({
  variables,
  hint,
  onPick,
}: {
  variables: readonly Variable[]
  hint: string
  onPick: (name: string) => void
}) {
  const id = useId()
  const [search, setSearch] = useState("")
  const wanted = search.trim().toLocaleLowerCase()
  const found = variables.filter(({ name, label }) =>
    `${label}\n${name}`.toLocaleLowerCase().includes(wanted),
  )
  const sections = [...new Set(found.map((item) => item.section))]
  return (
    <section
      aria-labelledby={id}
      className="flex w-full shrink-0 flex-col gap-3 rounded-lg border bg-muted p-3 @2xl:h-136 @2xl:w-80"
    >
      <div className="flex items-center justify-between gap-2">
        <Text id={id} size="small" weight="plus">
          {m.add_a_dynamic_field()}
        </Text>
        <Badge>{variables.length}</Badge>
      </div>
      <Input
        type="search"
        aria-label={m.search_fields()}
        placeholder={m.search_fields()}
        value={search}
        onChange={(event) => setSearch(event.target.value)}
        // the form around the editor must not be sent from here
        onKeyDown={(event) => event.key === "Enter" && event.preventDefault()}
      />
      <div className="-m-1 flex max-h-96 flex-col gap-3 overflow-x-hidden overflow-y-auto p-1 @2xl:max-h-none @2xl:min-h-0 @2xl:flex-1">
        {sections.map((section) => (
          <fieldset key={section} className="flex min-w-0 flex-col gap-1.5">
            <legend className="mb-1.5 text-xs text-muted-foreground">{section}</legend>
            <div className="flex flex-wrap gap-1.5">
              {found.flatMap(({ name, label, section: own, icon: Icon = Plus }) =>
                own !== section ? (
                  []
                ) : (
                  <Button
                    key={name}
                    type="button"
                    size="small"
                    variant="secondary"
                    className="max-w-full"
                    onClick={() => onPick(name)}
                  >
                    <Icon aria-hidden />
                    <span className="truncate">{label}</span>
                  </Button>
                ),
              )}
            </div>
          </fieldset>
        ))}
        {found.length === 0 ? (
          <Text size="small" className="text-muted-foreground">
            {m.nothing_found()}
          </Text>
        ) : null}
      </div>
      <Text size="small" className="text-muted-foreground">
        {hint}
      </Text>
    </section>
  )
}
