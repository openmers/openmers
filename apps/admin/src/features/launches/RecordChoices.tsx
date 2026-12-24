import { Checkbox, Hint, Label } from "@openmers/ui"
import { useId } from "react"
import { m } from "../../paraglide/messages.js"

export type Choice = { id: string; name: string; live: boolean }

/** Records to tick; one that is chosen but was deleted since can only be taken out. */
export function RecordChoices({
  label,
  hint,
  empty,
  choices,
  value,
  onChange,
}: {
  label: string
  hint: string
  empty: string
  choices: Choice[]
  value: string[]
  onChange: (ids: string[]) => void
}) {
  const id = useId()
  const gone = value.filter((chosen) => !choices.some((choice) => choice.id === chosen))
  const all = [
    ...choices,
    ...gone.map((missing) => ({ id: missing, name: m.deleted_record(), live: false })),
  ]
  return (
    <fieldset className="flex flex-col gap-2">
      <legend className="mb-1 font-medium text-sm">{label}</legend>
      {all.map((choice) => (
        <div key={choice.id} className="flex items-center gap-2">
          <Checkbox
            id={`${id}-${choice.id}`}
            checked={value.includes(choice.id)}
            onCheckedChange={(checked) =>
              onChange(
                checked ? [...value, choice.id] : value.filter((chosen) => chosen !== choice.id),
              )
            }
          />
          <Label htmlFor={`${id}-${choice.id}`}>{choice.name}</Label>
          {choice.live ? <Hint>{m.launch_live_now()}</Hint> : null}
        </div>
      ))}
      <Hint>{all.length === 0 ? empty : hint}</Hint>
    </fieldset>
  )
}
