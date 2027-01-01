import { Hint, IconButton, Input } from "@openmers/ui"
import { Check, Trash2, X } from "@openmers/ui/icons"
import { useQuery } from "@tanstack/react-query"
import { type ReactNode, useRef } from "react"
import { rpc } from "../../../lib/api"
import { lower } from "../../../lib/text"
import { m } from "../../../paraglide/messages.js"
import { type OptionDraft, splitValues, withName, withValues } from "../productOptionsForm"
import { SuggestInput } from "./SuggestInput"
import { ValueTag } from "./ValueTag"

/** Offered to a shop that has no options yet. */
const COMMON = [m.option_name_size(), m.color(), m.material()]

/** One option on a single line: its name, its values one after the other, and what ends it. */
export function OptionRow({
  option,
  taken,
  isNew,
  pending,
  problem,
  onName,
  onChange,
  onDone,
  onRemove,
  children,
}: {
  /** Nothing until it has a name. */
  option: OptionDraft | null
  /** Names of the product's other options. */
  taken: readonly string[]
  isNew: boolean
  pending: boolean
  problem: string | null
  onName: (name: string) => void
  onChange: (option: OptionDraft) => void
  onDone: () => void
  onRemove: () => void
  /** Below the line. */
  children?: ReactNode
}) {
  const used = useQuery(rpc.admin.products.usedOptions.queryOptions()).data ?? []
  const values = useRef<HTMLInputElement>(null)
  const names = [...new Set([...used.map(({ name }) => name), ...COMMON])].filter(
    (name) => !taken.some((other) => lower(other) === lower(name)),
  )
  const offers = used
    .filter(({ name }) => lower(name) === lower(option?.name ?? ""))
    .flatMap((item) => item.values)
    .filter((name) => !option?.values.some((value) => lower(value.name) === lower(name)))

  return (
    <fieldset
      disabled={pending}
      aria-label={option ? m.edit_option({ name: option.name }) : m.add_option()}
      className="flex min-w-0 basis-full flex-col gap-2"
    >
      <div className="flex items-start gap-2">
        <div className="flex min-w-0 flex-1 flex-wrap items-center gap-1.5">
          {option ? (
            <>
              <div className="w-40">
                <Input
                  id="option-name"
                  size="small"
                  aria-label={m.option_name()}
                  maxLength={100}
                  value={option.name}
                  onChange={(event) => onChange({ ...option, name: event.target.value })}
                  onKeyDown={(event) => {
                    if (event.key !== "Enter") return
                    event.preventDefault()
                    values.current?.focus()
                  }}
                />
              </div>
              {option.values.map((value) => (
                <ValueTag
                  key={value.code}
                  name={value.name}
                  onRename={(name) => onChange(withName(option, value.code, name))}
                  onRemove={() =>
                    onChange({ ...option, values: option.values.filter((item) => item !== value) })
                  }
                />
              ))}
              <div className="w-32">
                <SuggestInput
                  ref={(node) => {
                    // the name was just chosen: its values come next
                    if (node && !values.current && isNew) node.focus()
                    values.current = node
                  }}
                  id="option-value"
                  label={m.add_value()}
                  offers={offers}
                  className="rounded-full"
                  onPick={(text) => onChange(withValues(option, splitValues(text)))}
                  onEmptyEnter={onDone}
                  onEmptyBackspace={() =>
                    option.values.length > 0 &&
                    onChange({ ...option, values: option.values.slice(0, -1) })
                  }
                />
              </div>
            </>
          ) : (
            <div className="w-52">
              <SuggestInput
                ref={(node) => node?.focus()}
                id="option-search"
                label={m.option_search()}
                offers={names}
                search
                onPick={onName}
              />
            </div>
          )}
        </div>
        <div className="flex shrink-0 items-center gap-1">
          <IconButton
            type="button"
            size="small"
            variant="transparent"
            aria-label={option ? m.remove_option({ name: option.name }) : m.cancel()}
            title={option ? m.remove_2() : m.cancel()}
            className={option ? "text-destructive hover:text-destructive" : undefined}
            onMouseDown={(event) => event.preventDefault()}
            onClick={onRemove}
          >
            {option ? <Trash2 aria-hidden /> : <X aria-hidden />}
          </IconButton>
          <IconButton
            type="button"
            size="small"
            aria-label={m.save_option()}
            title={m.done()}
            disabled={!option}
            isLoading={pending}
            className="rounded-full bg-primary text-primary-foreground hover:bg-primary/90 hover:text-primary-foreground"
            onClick={onDone}
          >
            <Check aria-hidden />
          </IconButton>
        </div>
      </div>
      {problem ? (
        <Hint variant="error" role="alert" data-error="">
          {problem}
        </Hint>
      ) : null}
      {children}
    </fieldset>
  )
}
