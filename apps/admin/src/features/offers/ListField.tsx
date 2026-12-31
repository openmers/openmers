import {
  Badge,
  Button,
  cn,
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
  Hint,
  IconButton,
} from "@openmers/ui"
import { ArrowDown, ArrowUp, ChevronDown, Copy, Ellipsis, Plus, Trash2 } from "@openmers/ui/icons"
import { useState } from "react"
import { Collapse } from "../../components/Collapse"
import { m } from "../../paraglide/messages.js"
import { ConfigFields } from "./ConfigFields"
import type { OfferField } from "./fields"
import type { Config } from "./fields/types"

/** What a row says itself, to tell it from the others. */
const titleOf = ({ label, title, heading, text }: Config) =>
  String(label || title || heading || text || "")

/** Rows of the same few settings, such as the rewards of a cart; one is open at a time. */
export function ListField({
  field,
  value,
  root,
  onChange,
  onExpect,
}: {
  field: OfferField & { type: "list" }
  value: Config[]
  root: Config
  onChange: (value: Config[]) => void
  onExpect: (values: Config[][]) => void
}) {
  const { label, row: singular, hint, fields, add, start, max, badges, color } = field
  const [open, setOpen] = useState(0)
  const accent = typeof root.accent === "string" ? root.accent : "var(--primary)"
  const withRow = (index: number, row: Config) =>
    value.map((item, other) => (other === index ? row : item))
  function move(from: number, to: number) {
    const next = [...value]
    next.splice(to, 0, ...next.splice(from, 1))
    onChange(next)
    setOpen(to)
  }
  return (
    <fieldset className="flex flex-col gap-2">
      <legend className="sr-only">{label}</legend>
      {hint ? <Hint>{hint}</Hint> : null}
      {value.map((row, index) => {
        const chip = color && { "--offer-accent": accent, background: color(index), color: "white" }
        const name = titleOf(row) || `${singular} ${index + 1}`
        return (
          <div
            // biome-ignore lint/suspicious/noArrayIndexKey: rows have no name of their own
            key={index}
            className={cn(
              "flex flex-col rounded-(--radius-item) border transition-colors",
              open === index
                ? "border-foreground/25 bg-card shadow-(--elevation-card)"
                : "bg-muted/60 hover:bg-muted",
            )}
          >
            <div className="flex items-center gap-2 p-1.5 ps-3">
              <button
                type="button"
                aria-expanded={open === index}
                onClick={() => setOpen(open === index ? -1 : index)}
                className="flex min-h-8 min-w-0 flex-1 cursor-pointer items-center gap-2 rounded-(--radius-inner) text-start font-medium outline-ring focus-visible:outline-2"
              >
                <ChevronDown
                  aria-hidden
                  className={`size-4 shrink-0 text-muted-foreground transition-transform ${open === index ? "" : "-rotate-90 rtl:rotate-90"}`}
                />
                <span
                  aria-hidden
                  style={chip}
                  className="grid size-6 shrink-0 place-items-center rounded-full bg-primary text-primary-foreground text-xs tabular-nums"
                >
                  {index + 1}
                </span>
                <span className="truncate">{name}</span>
                {badges?.(row, root).map((badge) => (
                  <Badge key={badge} color={badge.startsWith("-") ? "green" : "grey"}>
                    {badge}
                  </Badge>
                ))}
              </button>
              <DropdownMenu>
                <DropdownMenuTrigger asChild>
                  <IconButton
                    type="button"
                    size="small"
                    variant="transparent"
                    aria-label={`${m.offers_more()}: ${name}`}
                  >
                    <Ellipsis aria-hidden />
                  </IconButton>
                </DropdownMenuTrigger>
                <DropdownMenuContent align="end">
                  {index > 0 ? (
                    <DropdownMenuItem onSelect={() => move(index, index - 1)}>
                      <ArrowUp aria-hidden />
                      {m.offers_move_up()}
                    </DropdownMenuItem>
                  ) : null}
                  {index < value.length - 1 ? (
                    <DropdownMenuItem onSelect={() => move(index, index + 1)}>
                      <ArrowDown aria-hidden />
                      {m.offers_move_down()}
                    </DropdownMenuItem>
                  ) : null}
                  {value.length < max ? (
                    <DropdownMenuItem
                      onSelect={() => {
                        onChange(value.toSpliced(index + 1, 0, { ...row }))
                        setOpen(index + 1)
                      }}
                    >
                      <Copy aria-hidden />
                      {m.duplicate()}
                    </DropdownMenuItem>
                  ) : null}
                  <DropdownMenuItem
                    variant="destructive"
                    onSelect={() => onChange(value.toSpliced(index, 1))}
                  >
                    <Trash2 aria-hidden />
                    {m.delete()}
                  </DropdownMenuItem>
                </DropdownMenuContent>
              </DropdownMenu>
            </div>
            <Collapse open={open === index}>
              <div className="border-t p-3">
                <ConfigFields
                  fields={fields}
                  config={row}
                  root={root}
                  onSet={(key, next) => onChange(withRow(index, { ...row, [key]: next }))}
                  onExpect={(key, values) =>
                    onExpect(values.map((next) => withRow(index, { ...row, [key]: next })))
                  }
                />
              </div>
            </Collapse>
          </div>
        )
      })}
      {value.length < max ? (
        <Button
          type="button"
          size="small"
          variant="secondary"
          className="self-start"
          onClick={() => {
            onChange([...value, start])
            setOpen(value.length)
          }}
        >
          <Plus aria-hidden />
          {add}
        </Button>
      ) : null}
    </fieldset>
  )
}
