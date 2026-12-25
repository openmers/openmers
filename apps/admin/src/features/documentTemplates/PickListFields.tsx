import { IconButton, Switch, Text } from "@openmers/ui"
import { ArrowDown, ArrowUp } from "@openmers/ui/icons"
import { rowCardClass } from "../../components/LinkRows"
import { m } from "../../paraglide/messages.js"
import { NEEDED_FIELDS, PICK_LIST_FIELDS, type PickListField } from "./templateNames"

const ALL = Object.keys(PICK_LIST_FIELDS) as PickListField[]

/** The columns of the pick list: the switch shows one, the arrows move it. */
export function PickListFields({
  fields,
  disabled,
  onChange,
}: {
  fields: PickListField[]
  disabled: boolean
  onChange: (next: PickListField[]) => void
}) {
  function move(index: number, step: 1 | -1) {
    const next = [...fields]
    const [field] = next.splice(index, 1)
    if (field) next.splice(index + step, 0, field)
    onChange(next)
  }
  const hidden = ALL.filter((field) => !fields.includes(field))
  return (
    <ul aria-label={m.columns()} className={rowCardClass}>
      {[...fields, ...hidden].map((field, index) => {
        const name = PICK_LIST_FIELDS[field]
        const shown = index < fields.length
        return (
          <li
            key={field}
            className="flex items-center gap-2 border-b border-border px-4 py-2 last:border-b-0"
          >
            <Text size="small" className="me-auto">
              {name}
            </Text>
            {shown ? (
              <>
                <IconButton
                  type="button"
                  size="small"
                  aria-label={m.move_up({ name })}
                  disabled={disabled || index === 0}
                  onClick={() => move(index, -1)}
                >
                  <ArrowUp />
                </IconButton>
                <IconButton
                  type="button"
                  size="small"
                  aria-label={m.move_down({ name })}
                  disabled={disabled || index === fields.length - 1}
                  onClick={() => move(index, 1)}
                >
                  <ArrowDown />
                </IconButton>
              </>
            ) : null}
            <Switch
              aria-label={name}
              checked={shown}
              disabled={disabled || NEEDED_FIELDS.includes(field)}
              onCheckedChange={(on) =>
                onChange(on ? [...fields, field] : fields.filter((other) => other !== field))
              }
            />
          </li>
        )
      })}
    </ul>
  )
}
