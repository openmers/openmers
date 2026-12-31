import { Button, Hint, Input, Label, Text } from "@openmers/ui"
import { Plus, Trash2 } from "@openmers/ui/icons"
import { MoneyField } from "../../components/ScaledInput"
import { m } from "../../paraglide/messages.js"
import {
  type CalcDef,
  type CalcFieldDef,
  type CalcForm,
  emptyTier,
  type TierForm,
} from "./shippingCalculators"

// Integer args have no string cap in the contract; past the safe-integer digit count they lose precision.
const INT_INPUT_MAX_LENGTH = String(Number.MAX_SAFE_INTEGER).length

function setField(form: CalcForm, name: string, value: CalcForm[string]): CalcForm {
  return { ...form, [name]: value }
}

function TierRows({
  currency,
  idPrefix,
  rows,
  disabled,
  onChange,
}: {
  currency: string | null | undefined
  idPrefix: string
  rows: TierForm[]
  disabled: boolean
  onChange: (rows: TierForm[]) => void
}) {
  function replace(index: number, next: TierForm) {
    onChange(rows.map((row, at) => (at === index ? next : row)))
  }

  return (
    <div className="flex flex-col gap-2">
      <Text size="small" className="text-muted-foreground">
        {m.tiers_are_matched_from_the_top_leave_the()}
      </Text>
      {rows.map((row, index) => (
        <div key={row.id} className="flex flex-wrap items-end gap-2">
          <div className="flex w-32 flex-col gap-1">
            <Label htmlFor={`${idPrefix}tier-${index}-upTo`}>{m.up_to_2()}</Label>
            <Input
              id={`${idPrefix}tier-${index}-upTo`}
              inputMode="numeric"
              maxLength={INT_INPUT_MAX_LENGTH}
              value={row.upTo}
              disabled={disabled}
              onChange={(event) => replace(index, { ...row, upTo: event.target.value })}
            />
          </div>
          <div className="flex w-40 flex-col gap-1">
            <MoneyField
              id={`${idPrefix}tier-${index}-amount`}
              label={m.amount()}
              currency={currency}
              maxLength={INT_INPUT_MAX_LENGTH}
              value={row.amount}
              disabled={disabled}
              onChange={(amount) => replace(index, { ...row, amount })}
            />
          </div>
          {disabled ? null : (
            <Button
              type="button"
              size="small"
              variant="secondary"
              aria-label={m.remove_tier({ index: index + 1 })}
              onClick={() => onChange(rows.filter((_, at) => at !== index))}
            >
              <Trash2 aria-hidden />
              {m.remove_2()}
            </Button>
          )}
        </div>
      ))}
      {disabled ? null : (
        <Button
          type="button"
          size="small"
          variant="secondary"
          className="w-fit"
          onClick={() => onChange([...rows, emptyTier()])}
        >
          <Plus aria-hidden />
          {m.add_tier()}
        </Button>
      )}
    </div>
  )
}

function FieldInput({
  currency,
  idPrefix,
  field,
  form,
  disabled,
  onChange,
}: {
  currency: string | null | undefined
  idPrefix: string
  field: CalcFieldDef
  form: CalcForm
  disabled: boolean
  onChange: (form: CalcForm) => void
}) {
  const id = `${idPrefix}calc-${field.name}`
  const value = form[field.name]
  if (field.kind === "tiers") {
    return (
      <div className="flex flex-col gap-1 sm:col-span-2">
        <Label htmlFor={id}>{field.label}</Label>
        <TierRows
          currency={currency}
          idPrefix={idPrefix}
          rows={Array.isArray(value) ? value : []}
          disabled={disabled}
          onChange={(rows) => onChange(setField(form, field.name, rows))}
        />
      </div>
    )
  }
  const shared = {
    id,
    maxLength: INT_INPUT_MAX_LENGTH,
    value: typeof value === "string" ? value : "",
    disabled,
  }
  const set = (next: string) => onChange(setField(form, field.name, next))
  return (
    <div className="flex flex-col gap-1">
      {field.money ? (
        <MoneyField {...shared} label={field.label} currency={currency} onChange={set} />
      ) : (
        <>
          <Label htmlFor={id}>{field.label}</Label>
          <Input {...shared} inputMode="numeric" onChange={(event) => set(event.target.value)} />
        </>
      )}
      {field.hint ? <Hint>{field.hint}</Hint> : null}
    </div>
  )
}

/** One argument set of a calculator; `idPrefix` keeps ids unique when the form shows several sets. */
export function CalculatorFields({
  currency,
  idPrefix = "",
  def,
  form,
  disabled,
  onChange,
}: {
  /** Currency of the amounts; unknown = they are shown in minor units. */
  currency: string | null | undefined
  idPrefix?: string
  def: CalcDef
  form: CalcForm
  disabled: boolean
  onChange: (form: CalcForm) => void
}) {
  return (
    <div className="grid gap-3 sm:grid-cols-2">
      {def.fields.map((field) => (
        <FieldInput
          key={field.name}
          currency={currency}
          idPrefix={idPrefix}
          field={field}
          form={form}
          disabled={disabled}
          onChange={onChange}
        />
      ))}
    </div>
  )
}
