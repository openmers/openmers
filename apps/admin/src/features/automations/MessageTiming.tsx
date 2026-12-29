import { Hint, Label, NumberInput } from "@openmers/ui"
import { useState } from "react"
import { ChoiceField } from "../../components/ChoiceField"
import { SwitchRow } from "../../components/SettingsPage"
import { m } from "../../paraglide/messages.js"
import { TRIGGERS, type Trigger } from "./triggers"

const HOURS = { hours: 1, days: 24 } as const
const YEAR_HOURS = 8_760

export type Timing = { waitHours: number; orderNumber: number | null; unlessOrdered: boolean }

/** When a message goes out and to whom. `waitHours` is NaN while the field holds no usable number. */
export function MessageTiming({
  value,
  first,
  trigger,
  onChange,
}: {
  value: Timing
  first: boolean
  trigger: Trigger
  onChange: (value: Timing) => void
}) {
  const [unit, setUnit] = useState<keyof typeof HOURS>(
    value.waitHours > 0 && value.waitHours % 24 === 0 ? "days" : "hours",
  )
  const [amount, setAmount] = useState(String(value.waitHours / HOURS[unit]))
  function wait(text: string, per: keyof typeof HOURS) {
    const hours = text.trim() === "" ? Number.NaN : Number(text) * HOURS[per]
    const usable = Number.isInteger(hours) && hours >= 0 && hours <= YEAR_HOURS
    onChange({ ...value, waitHours: usable ? hours : Number.NaN })
  }
  const invalid = Number.isNaN(value.waitHours)
  return (
    <div className="flex flex-col gap-4">
      <div className="flex flex-wrap items-end gap-3">
        <div className="flex w-40 flex-col gap-1">
          <Label htmlFor="message-wait">{m.aut_wait()}</Label>
          <NumberInput
            id="message-wait"
            type="number"
            min={0}
            value={amount}
            aria-invalid={invalid || undefined}
            onChange={(event) => {
              setAmount(event.target.value)
              wait(event.target.value, unit)
            }}
          />
        </div>
        <ChoiceField
          id="message-unit"
          label={first ? TRIGGERS[trigger].after : m.aut_after_message()}
          value={unit}
          options={[
            { value: "hours", label: m.unit_hours() },
            { value: "days", label: m.unit_days() },
          ]}
          disabled={false}
          onChange={(next) => {
            const per = next as keyof typeof HOURS
            setUnit(per)
            wait(amount, per)
          }}
        />
      </div>
      {invalid ? (
        <Hint variant="error" role="alert">
          {m.enter_a_whole_number_up_to_a_year()}
        </Hint>
      ) : null}
      {trigger === "order_placed" ? (
        <ChoiceField
          id="message-order"
          label={m.aut_which_order()}
          value={String(value.orderNumber ?? "any")}
          options={[
            { value: "any", label: m.aut_any_order() },
            { value: "1", label: m.aut_first_order() },
            { value: "2", label: m.aut_second_order() },
            { value: "3", label: m.aut_third_order() },
            ...(value.orderNumber !== null && value.orderNumber > 3
              ? [
                  {
                    value: String(value.orderNumber),
                    label: m.aut_if_nth_order({ number: value.orderNumber }),
                  },
                ]
              : []),
          ]}
          disabled={false}
          onChange={(next) =>
            onChange({ ...value, orderNumber: next === "any" ? null : Number(next) })
          }
        />
      ) : null}
      <SwitchRow
        label={m.aut_unless_ordered()}
        hint={m.aut_unless_ordered_hint()}
        checked={value.unlessOrdered}
        onChange={(unlessOrdered) => onChange({ ...value, unlessOrdered })}
      />
    </div>
  )
}
