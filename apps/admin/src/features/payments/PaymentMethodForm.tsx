import { Alert, Button, Container, Hint, Input, Label, Switch } from "@openmers/ui"
import type { FormEvent, ReactNode } from "react"
import { m } from "../../paraglide/messages.js"
import { type ChannelOption, ChannelsField } from "../channels/ChannelsField"
import { PaymentHandlerEditor } from "./PaymentHandlerEditor"
import type { HandlerDef } from "./paymentHandlers"
import type { FieldErrors, PaymentField, PaymentFormValues } from "./paymentsForm"

function FieldError({ name, errors }: { name: PaymentField; errors: FieldErrors }) {
  const error = errors[name]
  if (!error) return null
  return (
    <Hint id={`${name}-error`} variant="error">
      {error}
    </Hint>
  )
}

/** Controlled payment method fields; the caller validates against the mirrored schemas. */
export function PaymentMethodForm({
  mode,
  defs,
  values,
  errors,
  canSave,
  pending,
  onChange,
  onSubmit,
  channels,
  queryError,
  children,
}: {
  mode: "create" | "edit"
  defs: readonly HandlerDef[]
  values: PaymentFormValues
  errors: FieldErrors
  canSave: boolean
  pending: boolean
  onChange: (values: PaymentFormValues) => void
  onSubmit: () => void
  /** `undefined` when the admin cannot list channels. */
  channels?: ChannelOption[]
  /** Failed required-query message; blocks submit while set. */
  queryError?: string
  children?: ReactNode
}) {
  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    onSubmit()
  }

  return (
    <Container>
      <form className="flex flex-col gap-4" onSubmit={submit} noValidate>
        {queryError ? <Alert variant="error">{queryError}</Alert> : null}
        {errors.form ? <Alert variant="error">{errors.form}</Alert> : null}
        <fieldset className="flex flex-col gap-3" disabled={!canSave}>
          <div className="flex flex-col gap-1">
            <Label htmlFor="name">{m.name()}</Label>
            <Input
              id="name"
              value={values.name}
              aria-invalid={errors.name ? true : undefined}
              aria-describedby={errors.name ? "name-error" : undefined}
              onChange={(event) => onChange({ ...values, name: event.target.value })}
            />
            {errors.name ? <FieldError name="name" errors={errors} /> : null}
          </div>

          <div className="flex flex-col gap-1">
            <Label htmlFor="code">{m.code()}</Label>
            <Input
              id="code"
              value={values.code}
              readOnly={mode === "edit"}
              disabled={mode === "edit"}
              aria-invalid={errors.code ? true : undefined}
              aria-describedby={errors.code ? "code-error" : undefined}
              onChange={(event) => onChange({ ...values, code: event.target.value })}
            />
            <Hint>
              {mode === "edit"
                ? m.the_code_identifies_the_method_and_cannot_be()
                : m.generated_from_the_name_when_left_empty()}
            </Hint>
            {errors.code ? <FieldError name="code" errors={errors} /> : null}
          </div>

          <div className="flex flex-col gap-1">
            <Label htmlFor="position">{m.position()}</Label>
            <Input
              id="position"
              inputMode="numeric"
              value={values.position}
              aria-invalid={errors.position ? true : undefined}
              aria-describedby={errors.position ? "position-error" : undefined}
              onChange={(event) => onChange({ ...values, position: event.target.value })}
            />
            {mode === "create" ? <Hint>{m.empty_means_0()}</Hint> : null}
            {errors.position ? <FieldError name="position" errors={errors} /> : null}
          </div>
        </fieldset>

        <PaymentHandlerEditor
          defs={defs}
          code={values.handlerCode}
          form={values.handler}
          disabled={!canSave}
          error={errors.handler}
          onChange={(handlerCode, handler) => onChange({ ...values, handlerCode, handler })}
        />

        <div className="flex items-center gap-2">
          <Switch
            id="enabled"
            checked={values.enabled}
            disabled={!canSave}
            aria-label={m.enabled()}
            onCheckedChange={(enabled) => onChange({ ...values, enabled })}
          />
          <div className="flex flex-col">
            <Label htmlFor="enabled">{m.enabled()}</Label>
            {mode === "create" ? (
              <Hint>{m.new_methods_start_disabled_enable_when_the_details()}</Hint>
            ) : null}
          </div>
        </div>

        {channels ? (
          <ChannelsField
            channels={channels}
            value={values.channelIds}
            noun={m.payment_method_3()}
            disabled={!canSave}
            error={errors.channelIds}
            onChange={(channelIds) => onChange({ ...values, channelIds })}
          />
        ) : null}

        <div className="flex items-center justify-end gap-2">
          {children}
          {canSave ? (
            <Button type="submit" isLoading={pending} disabled={Boolean(queryError)}>
              {mode === "create" ? m.create() : m.save()}
            </Button>
          ) : null}
        </div>
      </form>
    </Container>
  )
}
