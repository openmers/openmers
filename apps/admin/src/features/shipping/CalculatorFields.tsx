import { Button, Hint, Input, Label, Text } from "@openmers/ui"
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
  idPrefix,
  rows,
  disabled,
  onChange,
}: {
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
        Tiers are matched from the top. Leave the last upper bound empty for no upper limit.
      </Text>
      {rows.map((row, index) => (
        <div key={row.id} className="flex flex-wrap items-end gap-2">
          <div className="flex w-32 flex-col gap-1">
            <Label htmlFor={`${idPrefix}tier-${index}-upTo`}>Up to</Label>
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
            <Label htmlFor={`${idPrefix}tier-${index}-amount`}>Amount (minor units)</Label>
            <Input
              id={`${idPrefix}tier-${index}-amount`}
              inputMode="numeric"
              maxLength={INT_INPUT_MAX_LENGTH}
              value={row.amount}
              disabled={disabled}
              onChange={(event) => replace(index, { ...row, amount: event.target.value })}
            />
          </div>
          {disabled ? null : (
            <Button
              type="button"
              size="small"
              variant="secondary"
              aria-label={`Remove tier ${index + 1}`}
              onClick={() => onChange(rows.filter((_, at) => at !== index))}
            >
              Remove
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
          Add tier
        </Button>
      )}
    </div>
  )
}

function FieldInput({
  idPrefix,
  field,
  form,
  disabled,
  onChange,
}: {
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
          idPrefix={idPrefix}
          rows={Array.isArray(value) ? value : []}
          disabled={disabled}
          onChange={(rows) => onChange(setField(form, field.name, rows))}
        />
      </div>
    )
  }
  return (
    <div className="flex flex-col gap-1">
      <Label htmlFor={id}>{field.label}</Label>
      <Input
        id={id}
        inputMode="numeric"
        maxLength={INT_INPUT_MAX_LENGTH}
        value={typeof value === "string" ? value : ""}
        disabled={disabled}
        onChange={(event) => onChange(setField(form, field.name, event.target.value))}
      />
      {field.hint ? <Hint>{field.hint}</Hint> : null}
    </div>
  )
}

/** One argument set of a calculator; `idPrefix` keeps ids unique when the form shows several sets. */
export function CalculatorFields({
  idPrefix = "",
  def,
  form,
  disabled,
  onChange,
}: {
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
