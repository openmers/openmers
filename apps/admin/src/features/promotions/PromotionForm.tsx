import { Alert, Button, Container, Heading, Hint, Label, Switch } from "@openmers/ui"
import type { FormEvent } from "react"
import { type ChannelOption, ChannelsField } from "../channels/ChannelsField"
import { PageColumns } from "../shell/PageColumns"
import { PromotionCombinations } from "./PromotionCombinations"
import { audienceChoice, minimumChoice, PromotionCondition } from "./PromotionCondition"
import { PromotionSummary } from "./PromotionSummary"
import { PromotionTextField, type TextField } from "./PromotionTextField"
import { PromotionValue } from "./PromotionValue"
import { randomCode } from "./promotionCode"
import type { PromotionKind } from "./promotionKinds"
import type { FieldErrors, PromotionFormValues } from "./promotionsForm"
import { ACTION_DEFS, CONDITION_DEFS } from "./promotionsRules"
import { RuleEditor } from "./RuleEditor"

const nameField: TextField = { name: "name", label: "Name", maxLength: 200 }
const codeField: TextField = {
  name: "couponCode",
  label: "Coupon code",
  maxLength: 100,
  hint: "Empty means the discount applies by itself, without a code.",
}
const useFields: TextField[] = [
  {
    name: "usageLimit",
    label: "Usage limit",
    type: "number",
    hint: "How many orders can use it in total. Empty means unlimited.",
  },
  {
    name: "perCustomerLimit",
    label: "Per-customer limit",
    type: "number",
    hint: "Empty means unlimited.",
  },
  { name: "startsAt", label: "Starts at", type: "datetime-local" },
  { name: "endsAt", label: "Ends at", type: "datetime-local" },
]
const priorityField: TextField = {
  name: "priority",
  label: "Priority",
  type: "number",
  hint: "With several promotions, the higher number is applied first.",
}

const toggles: { name: "enabled" | "applyToContract"; label: string; hint?: string }[] = [
  { name: "enabled", label: "Enabled" },
  {
    name: "applyToContract",
    label: "Apply to contract prices",
    hint: "Also discount prices agreed with a company.",
  },
]

/** Controlled promotion fields; the caller validates with the contract schemas. */
export function PromotionForm({
  mode,
  kind,
  used,
  uniqueCodes = false,
  values,
  errors,
  canSave,
  pending,
  onChange,
  onSubmit,
  channels,
}: {
  mode: "create" | "edit"
  /** Which form asks for the rules; `custom` edits them as they are. */
  kind: PromotionKind
  used?: number
  /** Has one-time codes, so it never applies by itself. */
  uniqueCodes?: boolean
  values: PromotionFormValues
  errors: FieldErrors
  canSave: boolean
  pending: boolean
  onChange: (values: PromotionFormValues) => void
  onSubmit: () => void
  /** Omitted when the admin cannot list channels; the section is then hidden. */
  channels?: ChannelOption[]
}) {
  const disabled = !canSave
  const fields = { values, errors, onChange }
  const rules = { values, disabled, onChange }

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    onSubmit()
  }

  const main = (
    <>
      {errors.form ? <Alert variant="error">{errors.form}</Alert> : null}
      <Container>
        <fieldset className="flex flex-col gap-3" disabled={disabled}>
          <PromotionTextField {...fields} field={nameField} />
          <PromotionTextField {...fields} field={codeField} />
          {canSave ? (
            <Button
              type="button"
              size="small"
              variant="secondary"
              className="self-start"
              onClick={() => onChange({ ...values, couponCode: randomCode() })}
            >
              Generate a random code
            </Button>
          ) : null}
        </fieldset>
      </Container>
      {kind === "custom" ? (
        <Container className="flex flex-col gap-4">
          <RuleEditor
            title="Conditions"
            addLabel="Add condition"
            empty="No conditions: every cart gets the discount."
            defs={CONDITION_DEFS}
            rules={values.conditions}
            disabled={disabled}
            error={errors.conditions}
            onChange={(conditions) => onChange({ ...values, conditions })}
          />
          <RuleEditor
            title="Actions"
            addLabel="Add action"
            empty="Add what the buyer saves."
            defs={ACTION_DEFS}
            rules={values.actions}
            disabled={disabled}
            error={errors.actions}
            onChange={(actions) => onChange({ ...values, actions })}
          />
        </Container>
      ) : (
        <>
          <PromotionValue {...rules} kind={kind} error={errors.actions} />
          {kind === "buyXGetY" ? null : <PromotionCondition {...rules} choice={minimumChoice} />}
          <PromotionCondition {...rules} choice={audienceChoice} error={errors.conditions} />
        </>
      )}
      <Container>
        <fieldset className="flex flex-col gap-3" disabled={disabled}>
          <Heading level="h2">Limits and dates</Heading>
          <div className="grid gap-3 sm:grid-cols-2">
            {useFields.map((field) => (
              <PromotionTextField key={field.name} {...fields} field={field} />
            ))}
          </div>
        </fieldset>
      </Container>
      <PromotionCombinations {...rules} />
      <Container>
        <fieldset className="flex flex-col gap-3" disabled={disabled}>
          <Heading level="h2">More settings</Heading>
          {toggles.map((toggle) => (
            <div key={toggle.name} className="flex flex-wrap items-center gap-2">
              <Switch
                id={toggle.name}
                checked={values[toggle.name]}
                aria-label={toggle.label}
                onCheckedChange={(checked) => onChange({ ...values, [toggle.name]: checked })}
              />
              <Label htmlFor={toggle.name}>{toggle.label}</Label>
              {toggle.hint ? <Hint>{toggle.hint}</Hint> : null}
            </div>
          ))}
          <PromotionTextField {...fields} field={priorityField} />
          {channels ? (
            <ChannelsField
              channels={channels}
              value={values.channelIds}
              noun="promotion"
              disabled={disabled}
              error={errors.channelIds}
              onChange={(channelIds) => onChange({ ...values, channelIds })}
            />
          ) : null}
        </fieldset>
      </Container>
      {canSave ? (
        <div className="flex justify-end">
          <Button type="submit" isLoading={pending}>
            {mode === "create" ? "Create" : "Save"}
          </Button>
        </div>
      ) : null}
    </>
  )

  return (
    <form onSubmit={submit} noValidate>
      <PageColumns
        main={main}
        aside={
          <PromotionSummary kind={kind} values={values} used={used} uniqueCodes={uniqueCodes} />
        }
      />
    </form>
  )
}
