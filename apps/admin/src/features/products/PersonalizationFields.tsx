import {
  Button,
  Checkbox,
  Hint,
  Input,
  Label,
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
  Switch,
  Text,
} from "@openmers/ui"
import { m } from "../../paraglide/messages.js"
import {
  emptyPersonalizationField,
  PERSONALIZATION_TYPES,
  type PersonalizationFieldType,
  type PersonalizationFieldValues,
  type PersonalizationValues,
  personalizationTypeLabel,
} from "./personalizationForm"
import { SurchargeField } from "./SurchargeField"

function TypeSelect({
  id,
  value,
  onChange,
}: {
  id: string
  value: PersonalizationFieldType
  onChange: (value: PersonalizationFieldType) => void
}) {
  return (
    <Select value={value} onValueChange={(next) => onChange(next as PersonalizationFieldType)}>
      <SelectTrigger id={id} aria-labelledby={`${id}-label`}>
        <SelectValue />
      </SelectTrigger>
      <SelectContent>
        {PERSONALIZATION_TYPES.map((type) => (
          <SelectItem key={type} value={type}>
            {personalizationTypeLabel[type]}
          </SelectItem>
        ))}
      </SelectContent>
    </Select>
  )
}

function FieldRow({
  index,
  field,
  currencies,
  onChange,
  onRemove,
}: {
  index: number
  currencies: readonly string[]
  field: PersonalizationFieldValues
  onChange: (field: PersonalizationFieldValues) => void
  onRemove: () => void
}) {
  const id = `personalization-${index}`
  const update = (patch: Partial<PersonalizationFieldValues>) => onChange({ ...field, ...patch })

  return (
    <div className="flex flex-col gap-3 rounded-lg border border-border p-3">
      <div className="flex items-center justify-between gap-2">
        <Text size="small" weight="plus">
          {m.field_2({ index: index + 1 })}
        </Text>
        <Button type="button" variant="transparent" size="small" onClick={onRemove}>
          {m.remove_field()}
        </Button>
      </div>
      <div className="grid gap-3 md:grid-cols-2">
        <div className="flex flex-col gap-1">
          <Label id={`${id}-key-label`} htmlFor={`${id}-key`}>
            {m.key()}
          </Label>
          <Input
            id={`${id}-key`}
            maxLength={40}
            value={field.key}
            placeholder="engraving"
            onChange={(event) => update({ key: event.target.value })}
          />
          <Hint id={`${id}-key-hint`}>{m.lowercase_letters_digits_and_underscores()}</Hint>
        </div>
        <div className="flex flex-col gap-1">
          <Label id={`${id}-label-label`} htmlFor={`${id}-label`}>
            {m.label()}
          </Label>
          <Input
            id={`${id}-label`}
            value={field.label}
            placeholder={m.engraving_text()}
            onChange={(event) => update({ label: event.target.value })}
          />
        </div>
        <div className="flex flex-col gap-1">
          <Label id={`${id}-type-label`} htmlFor={`${id}-type`}>
            {m.type()}
          </Label>
          <TypeSelect id={`${id}-type`} value={field.type} onChange={(type) => update({ type })} />
        </div>
        <div className="flex items-end gap-2 pb-1">
          <Checkbox
            id={`${id}-required`}
            checked={field.required}
            onCheckedChange={(required) => update({ required })}
          />
          <Label htmlFor={`${id}-required`}>{m.required()}</Label>
        </div>
      </div>
      {field.type === "text" ? (
        <div className="grid gap-3 md:grid-cols-2">
          <div className="flex flex-col gap-1">
            <Label id={`${id}-maxLength-label`} htmlFor={`${id}-maxLength`}>
              {m.max_length()}
            </Label>
            <Input
              id={`${id}-maxLength`}
              type="number"
              min={1}
              max={1000}
              value={field.maxLength}
              onChange={(event) => update({ maxLength: event.target.value })}
            />
          </div>
          <div className="flex items-end gap-2 pb-1">
            <Checkbox
              id={`${id}-multiline`}
              checked={field.multiline}
              onCheckedChange={(multiline) => update({ multiline })}
            />
            <Label htmlFor={`${id}-multiline`}>{m.multiline()}</Label>
          </div>
        </div>
      ) : null}
      {field.type === "select" ? (
        <div className="flex flex-col gap-1">
          <Label id={`${id}-options-label`} htmlFor={`${id}-options`}>
            {m.options()}
          </Label>
          <Input
            id={`${id}-options`}
            value={field.options}
            placeholder={m.small_medium_large()}
            onChange={(event) => update({ options: event.target.value })}
          />
          <Hint id={`${id}-options-hint`}>{m.separate_options_with_commas()}</Hint>
        </div>
      ) : null}
      <SurchargeField
        id={`${id}-surcharge`}
        value={field.surcharge}
        shopCurrencies={currencies}
        onChange={(surcharge) => update({ surcharge })}
      />
    </div>
  )
}

/** Product personalization section: one switch plus up to ten editable field rows. */
export function PersonalizationFields({
  value,
  currencies = [],
  disabled,
  error,
  onChange,
}: {
  value: PersonalizationValues
  /** Currencies an extra price is asked in. */
  currencies?: readonly string[]
  disabled: boolean
  error?: string
  onChange: (value: PersonalizationValues) => void
}) {
  const updateField = (index: number, field: PersonalizationFieldValues) => {
    onChange({ ...value, fields: value.fields.map((row, i) => (i === index ? field : row)) })
  }
  const removeField = (index: number) => {
    onChange({ ...value, fields: value.fields.filter((_, i) => i !== index) })
  }
  const addField = () => {
    onChange({ ...value, fields: [...value.fields, emptyPersonalizationField()] })
  }

  return (
    <fieldset className="flex flex-col gap-3" disabled={disabled}>
      <legend className="text-sm font-medium text-foreground">{m.personalization()}</legend>
      <Text size="small" className="text-muted-foreground">
        {m.ask_the_customer_for_extra_input_when_ordering()}
      </Text>
      <div className="flex items-center gap-2">
        <Switch
          id="personalization-enabled"
          checked={value.enabled}
          onCheckedChange={(enabled) => onChange({ ...value, enabled })}
        />
        <Label htmlFor="personalization-enabled">{m.enable_personalization()}</Label>
      </div>
      {error ? <Hint variant="error">{error}</Hint> : null}
      {value.enabled ? (
        <div className="flex flex-col gap-3">
          {value.fields.map((field, index) => (
            <FieldRow
              key={field.id}
              index={index}
              field={field}
              currencies={currencies}
              onChange={(next) => updateField(index, next)}
              onRemove={() => removeField(index)}
            />
          ))}
          <div>
            <Button
              type="button"
              variant="secondary"
              size="small"
              onClick={addField}
              disabled={value.fields.length >= 10}
            >
              {m.add_field()}
            </Button>
          </div>
        </div>
      ) : null}
    </fieldset>
  )
}
