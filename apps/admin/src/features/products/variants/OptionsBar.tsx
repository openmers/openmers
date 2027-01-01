import { Button } from "@openmers/ui"
import { Plus } from "@openmers/ui/icons"
import { Fragment, type ReactNode, useState } from "react"
import { m } from "../../../paraglide/messages.js"
import { freshCode, type OptionDraft, optionsProblem } from "../productOptionsForm"
import { OptionRow } from "./OptionRow"

/** Values named in the bar; the rest is counted. */
const NAMED = 6

/** The product's options with their values; each is changed on a line of the bar itself. */
export function OptionsBar({
  options,
  disabled,
  live,
  pending = false,
  onSave,
  note,
  children,
}: {
  options: OptionDraft[]
  disabled: boolean
  /** Takes every step at once, for a product that is not stored; says why when it cannot. */
  live?: (options: OptionDraft[]) => string | null
  pending?: boolean
  /** Writes the whole list; says why when it could not. */
  onSave?: (options: OptionDraft[]) => Promise<string | null>
  /** Below an option that is being changed. */
  note?: (isNew: boolean) => ReactNode
  /** At the end of the bar. */
  children?: ReactNode
}) {
  const [editing, setEditing] = useState<{ draft: OptionDraft | null; isNew: boolean } | null>(null)
  const [problem, setProblem] = useState<string | null>(null)
  const draft = editing?.draft ?? null
  const others = options.filter((option) => option.code !== draft?.code)
  const merged = (next: OptionDraft) =>
    options.some((option) => option.code === next.code)
      ? options.map((option) => (option.code === next.code ? next : option))
      : [...options, next]

  function edit(option: OptionDraft | null) {
    setProblem(null)
    setEditing({ draft: option, isNew: option === null })
  }
  function change(next: OptionDraft) {
    const refused = live?.(merged(next)) ?? null
    setProblem(refused)
    if (!refused) setEditing((now) => now && { ...now, draft: next })
  }
  async function write(next: OptionDraft[]) {
    const refused = live ? live(next) : ((await onSave?.(next)) ?? null)
    setProblem(refused)
    if (!refused) setEditing(null)
  }
  function done() {
    if (!draft) return
    const wrong = optionsProblem(merged(draft))
    setProblem(wrong)
    if (!wrong) void write(merged(draft))
  }

  return (
    <div className="flex flex-wrap items-center gap-2 px-4 py-3">
      {others.map((option) => (
        <button
          key={option.code}
          type="button"
          disabled={disabled || pending}
          aria-label={m.edit_option({ name: option.name })}
          className="flex min-h-7 max-w-full cursor-pointer items-center gap-2 rounded-full bg-background ps-3 pe-1 text-sm shadow-(--elevation-input) outline-none transition-colors duration-100 hover:bg-muted focus-visible:shadow-(--elevation-input-focus) disabled:cursor-default"
          onClick={() => edit(option)}
        >
          <span className="shrink-0 font-medium">{option.name}</span>
          <span className="flex min-w-0 flex-wrap items-center rounded-full bg-accent px-1">
            {option.values.slice(0, NAMED).map((value, index) => (
              <Fragment key={value.code}>
                {index > 0 ? <span aria-hidden className="h-3 w-px bg-border" /> : null}
                <span className="px-1.5 py-px">{value.name}</span>
              </Fragment>
            ))}
            {option.values.length > NAMED ? (
              <span className="px-1.5 text-muted-foreground">+{option.values.length - NAMED}</span>
            ) : null}
          </span>
        </button>
      ))}
      {disabled || editing ? null : (
        <Button
          type="button"
          size="small"
          variant="transparent"
          aria-label={m.add_option()}
          title={m.add_option()}
          onClick={() => edit(null)}
        >
          <Plus aria-hidden />
          {options.length === 0 ? m.add_options_like() : null}
        </Button>
      )}
      {children && !editing ? <div className="ms-auto">{children}</div> : null}
      {editing ? (
        <OptionRow
          option={draft}
          taken={others.map(({ name }) => name)}
          isNew={editing.isNew}
          pending={pending}
          problem={problem}
          onName={(name) => change({ code: freshCode(name, options), name, values: [] })}
          onChange={change}
          onDone={done}
          onClear={() => {
            live?.(others)
            edit(null)
          }}
          onRemove={() => {
            // one that was never written has nothing to take back
            const known = draft && options.some((option) => option.code === draft.code)
            if (known) void write(others)
            else setEditing(null)
          }}
        >
          {note?.(editing.isNew)}
        </OptionRow>
      ) : null}
    </div>
  )
}
