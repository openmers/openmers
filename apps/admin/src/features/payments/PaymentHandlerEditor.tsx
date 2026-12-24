import {
  Hint,
  Input,
  Label,
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
  Text,
} from "@openmers/ui"
import { MoneyField } from "../../components/ScaledInput"
import { useChannelCurrency } from "../../lib/useChannelCurrency"
import { m } from "../../paraglide/messages.js"
import {
  emptyHandlerArgs,
  findHandler,
  type HandlerDef,
  type HandlerFieldDef,
  type HandlerForm,
} from "./paymentHandlers"

function setField(form: HandlerForm, name: string, value: string): HandlerForm {
  return { ...form, [name]: value }
}

function FieldInput({
  field,
  form,
  disabled,
  onChange,
}: {
  field: HandlerFieldDef
  form: HandlerForm
  disabled: boolean
  onChange: (form: HandlerForm) => void
}) {
  const id = `handler-${field.name}`
  const value = form[field.name] ?? ""
  const currency = useChannelCurrency()
  const numeric = field.kind === "int" || field.kind === "optionalInt"
  return (
    <div className="flex flex-col gap-1">
      {field.money ? null : <Label htmlFor={id}>{field.label}</Label>}
      {field.money ? (
        <MoneyField
          id={id}
          label={field.label}
          currency={currency}
          value={value}
          disabled={disabled}
          onChange={(next) => onChange(setField(form, field.name, next))}
        />
      ) : field.options ? (
        <Select
          value={value}
          disabled={disabled}
          onValueChange={(next) => onChange(setField(form, field.name, next))}
        >
          <SelectTrigger id={id} aria-label={field.label}>
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            {field.options.map((option) => (
              <SelectItem key={option.value} value={option.value}>
                {option.label}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
      ) : (
        <Input
          id={id}
          inputMode={numeric ? "numeric" : "text"}
          maxLength={field.maxLength ?? 500}
          value={value}
          disabled={disabled}
          onChange={(event) => onChange(setField(form, field.name, event.target.value))}
        />
      )}
      {field.hint ? <Hint>{field.hint}</Hint> : null}
    </div>
  )
}

/** Handler type plus the argument fields it asks for. */
export function PaymentHandlerEditor({
  defs,
  code,
  form,
  disabled,
  error,
  onChange,
}: {
  defs: readonly HandlerDef[]
  code: string
  form: HandlerForm
  disabled: boolean
  error?: string
  onChange: (code: string, form: HandlerForm) => void
}) {
  const def: HandlerDef | undefined = findHandler(defs, code)

  function changeCode(next: string) {
    const nextDef = findHandler(defs, next)
    onChange(next, nextDef ? emptyHandlerArgs(nextDef) : form)
  }

  return (
    <fieldset className="flex flex-col gap-3" disabled={disabled}>
      <legend className="text-sm font-medium text-foreground">{m.handler()}</legend>
      <div className="flex max-w-sm flex-col gap-1">
        <Label htmlFor="handler-code">{m.handler_type()}</Label>
        <Select value={code} disabled={disabled} onValueChange={changeCode}>
          <SelectTrigger id="handler-code" aria-label={m.handler_type()}>
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            {def ? null : (
              <SelectItem value={code} disabled>
                {code}
              </SelectItem>
            )}
            {defs.map((option) => (
              <SelectItem key={option.code} value={option.code}>
                {option.label}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
      </div>
      {def ? (
        <Text size="small" className="text-muted-foreground">
          {def.description}
        </Text>
      ) : (
        <Text size="small" className="text-muted-foreground">
          {m.this_stored_handler_is_not_installed_its_existing()}
        </Text>
      )}
      {def ? (
        <div className="grid gap-3 sm:grid-cols-2">
          {def.fields.map((field) => (
            <FieldInput
              key={field.name}
              field={field}
              form={form}
              disabled={disabled}
              onChange={(next) => onChange(code, next)}
            />
          ))}
        </div>
      ) : null}
      {error ? (
        <Hint variant="error" aria-live="polite">
          {error}
        </Hint>
      ) : null}
    </fieldset>
  )
}
