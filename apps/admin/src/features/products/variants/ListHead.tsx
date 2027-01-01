import {
  Button,
  cn,
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuRadioGroup,
  DropdownMenuRadioItem,
  DropdownMenuTrigger,
  IconButton,
  Input,
} from "@openmers/ui"
import { ArrowDownUp, Columns2, type LucideIcon, Rows3 } from "@openmers/ui/icons"
import type { ReactNode } from "react"
import { m } from "../../../paraglide/messages.js"
import type { ProductDetail } from "../productFormState"

export type VariantView = "details" | "table"

const NONE = "__none__"
const VIEWS: [VariantView, LucideIcon, string][] = [
  ["details", Columns2, m.variants_view_details()],
  ["table", Rows3, m.variants_view_table()],
]

/** What stands above the variants: how they are shown, how they are grouped, and the search. */
export function ListHead({
  options,
  view,
  group,
  q,
  onView,
  onGroup,
  onSearch,
  children,
}: {
  options: ProductDetail["options"]
  view: VariantView
  group: string | null
  q: string
  onView: (view: VariantView) => void
  onGroup: (option: string | null) => void
  onSearch: (q: string) => void
  /** At the end of the line: what adds a variant. */
  children?: ReactNode
}) {
  return (
    <div className="flex flex-col gap-2">
      <div className="flex items-center gap-1">
        <div className="flex rounded-full bg-accent p-0.5">
          {VIEWS.map(([value, Icon, label]) => (
            <Button
              key={value}
              type="button"
              variant="transparent"
              aria-label={label}
              aria-pressed={view === value}
              title={label}
              className={cn(
                "h-6.5 w-8 rounded-full p-0",
                "aria-pressed:bg-background aria-pressed:shadow-(--elevation-knob)",
              )}
              onClick={() => onView(value)}
            >
              <Icon aria-hidden />
            </Button>
          ))}
        </div>
        {options.length > 0 ? (
          <DropdownMenu>
            <DropdownMenuTrigger asChild>
              <IconButton
                type="button"
                size="small"
                variant="transparent"
                aria-label={m.group_variants()}
                title={m.group_variants()}
              >
                <ArrowDownUp aria-hidden />
              </IconButton>
            </DropdownMenuTrigger>
            <DropdownMenuContent align="start">
              <DropdownMenuRadioGroup
                value={group ?? NONE}
                onValueChange={(value) => onGroup(value === NONE ? null : value)}
              >
                <DropdownMenuRadioItem value={NONE}>{m.not_grouped()}</DropdownMenuRadioItem>
                {options.map((option) => (
                  <DropdownMenuRadioItem key={option.code} value={option.code}>
                    {m.group_by({ name: option.name })}
                  </DropdownMenuRadioItem>
                ))}
              </DropdownMenuRadioGroup>
            </DropdownMenuContent>
          </DropdownMenu>
        ) : null}
        <div className="ms-auto">{children}</div>
      </div>
      <Input
        type="search"
        aria-label={m.search_variants()}
        placeholder={m.search_variants()}
        value={q}
        onChange={(event) => onSearch(event.target.value)}
      />
    </div>
  )
}
