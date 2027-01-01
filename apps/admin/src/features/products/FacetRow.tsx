import {
  Button,
  Checkbox,
  Input,
  Popover,
  PopoverAnchor,
  PopoverContent,
  PopoverTrigger,
  Text,
} from "@openmers/ui"
import { Plus, X } from "@openmers/ui/icons"
import { useState } from "react"
import { m } from "../../paraglide/messages.js"
import type { FacetGroup, FacetValueOption } from "./facetValueOptions"

/** From this many values on, the list can be searched. */
const SEARCH_FROM = 9

/** One filter on a line: its name, the chosen values as chips, and the list that chooses them. */
export function FacetRow({
  group,
  isChosen,
  disabled,
  onToggle,
}: {
  group: FacetGroup
  isChosen: (option: FacetValueOption) => boolean
  disabled: boolean
  onToggle: (option: FacetValueOption, checked: boolean) => void
}) {
  const [q, setQ] = useState("")
  const typed = q.trim().toLocaleLowerCase()
  const shown = group.values.filter((option) => option.name.toLocaleLowerCase().includes(typed))

  return (
    <li className="flex items-start gap-4 border-divider border-t py-2 first:border-t-0">
      <span className="w-28 shrink-0 break-words py-1 text-sm">{group.name}</span>
      <Popover onOpenChange={() => setQ("")}>
        {/* The list stands at the start of the line, so it stays put while chips are added. */}
        <PopoverAnchor asChild>
          <div className="flex min-w-0 flex-1 flex-wrap items-center gap-1.5">
            {group.values.filter(isChosen).map((option) => (
              <span
                key={option.code}
                className="flex min-h-7 max-w-full items-center gap-1 rounded-(--radius-badge) bg-accent px-2 text-sm"
              >
                <span className="min-w-0 break-words">{option.name}</span>
                {option.offered === false ? (
                  <span className="text-muted-foreground">({m.not_offered_in_this_channel()})</span>
                ) : null}
                {disabled ? null : (
                  <button
                    type="button"
                    aria-label={m.remove_filter_value({ name: option.name })}
                    className="-me-1 cursor-pointer rounded-full p-0.5 text-muted-foreground outline-ring hover:text-foreground focus-visible:outline-2"
                    onClick={() => onToggle(option, false)}
                  >
                    <X aria-hidden className="size-3" />
                  </button>
                )}
              </span>
            ))}
            {disabled ? null : (
              <PopoverTrigger asChild>
                <Button
                  type="button"
                  size="small"
                  variant="transparent"
                  className="text-muted-foreground"
                  aria-label={m.choose_filter_values({ name: group.name })}
                >
                  <Plus aria-hidden />
                  {m.add_2()}
                </Button>
              </PopoverTrigger>
            )}
          </div>
        </PopoverAnchor>
        <PopoverContent align="start" className="w-64 gap-1 p-2">
          {group.values.length >= SEARCH_FROM ? (
            <Input
              type="search"
              aria-label={m.search()}
              placeholder={m.search()}
              value={q}
              onChange={(event) => setQ(event.target.value)}
            />
          ) : null}
          <div className="flex max-h-64 flex-col overflow-y-auto">
            {shown.map((option) => (
              // biome-ignore lint/a11y/noLabelWithoutControl: the checkbox inside is the control
              <label
                key={option.code}
                className="flex min-h-8 cursor-pointer items-center gap-2 rounded-(--radius-badge) px-2 hover:bg-accent"
              >
                <Checkbox
                  checked={isChosen(option)}
                  aria-label={option.name}
                  onCheckedChange={(checked) => onToggle(option, checked)}
                />
                <span className="min-w-0 break-words">{option.name}</span>
              </label>
            ))}
            {shown.length === 0 ? (
              <Text size="small" className="px-2 py-1 text-muted-foreground">
                {m.nothing_found()}
              </Text>
            ) : null}
          </div>
        </PopoverContent>
      </Popover>
    </li>
  )
}
