import { Hint, Input, Label, Switch } from "@openmers/ui"
import { RecordListField } from "../../components/RecordListField"
import { MoneyField, ScaledInput } from "../../components/ScaledInput"
import { useChannelCurrency } from "../../lib/useChannelCurrency"
import type { RuleDef, RuleForm } from "./promotionsRules"

// Integer args have no string cap in the contract; past the safe-integer digit count they lose precision.
const INT_INPUT_MAX_LENGTH = String(Number.MAX_SAFE_INTEGER).length

/** The arguments of one rule; `only` limits and orders them for a form that asks the rest itself. */
export function RuleFields({
  def,
  only,
  rule,
  disabled,
  onChange,
}: {
  def: RuleDef
  only?: readonly string[]
  rule: RuleForm
  disabled: boolean
  onChange: (rule: RuleForm) => void
}) {
  const currency = useChannelCurrency()
  function setArg(name: string, value: string | boolean) {
    onChange({ ...rule, args: { ...rule.args, [name]: value } })
  }

  const fields = only
    ? only.flatMap((name) => def.fields.find((field) => field.name === name) ?? [])
    : def.fields

  return (
    <div className="grid items-start gap-3 sm:grid-cols-2">
      {fields.map((field) => {
        const id = `rule-${rule.id}-${field.name}`
        const value = rule.args[field.name]
        const shared = {
          id,
          maxLength: field.kind === "int" ? INT_INPUT_MAX_LENGTH : undefined,
          value: typeof value === "string" ? value : "",
          disabled,
        }
        const set = (next: string) => setArg(field.name, next)
        if (field.record) {
          return (
            <RecordListField
              key={field.name}
              id={id}
              label={field.label}
              type={field.record}
              value={shared.value}
              disabled={disabled}
              onChange={set}
            />
          )
        }
        if (field.scale === "money") {
          return (
            <div key={field.name} className="flex flex-col gap-1">
              <MoneyField {...shared} label={field.label} currency={currency} onChange={set} />
            </div>
          )
        }
        return (
          <div key={field.name} className="flex flex-col gap-1">
            <Label htmlFor={id}>{field.label}</Label>
            {field.kind === "bool" ? (
              <Switch
                id={id}
                checked={value === true}
                disabled={disabled}
                aria-label={field.label}
                onCheckedChange={(checked) => setArg(field.name, checked)}
              />
            ) : field.scale === "percent" ? (
              <ScaledInput {...shared} digits={2} onChange={set} />
            ) : (
              <Input
                {...shared}
                inputMode="numeric"
                onChange={(event) => set(event.target.value)}
              />
            )}
            {field.hint ? <Hint>{field.hint}</Hint> : null}
          </div>
        )
      })}
    </div>
  )
}
