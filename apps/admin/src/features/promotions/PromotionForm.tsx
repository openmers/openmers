import { Alert, Button, Container, Heading, Hint, Label, Switch } from "@openmers/ui"
import type { FormEvent } from "react"
import { m } from "../../paraglide/messages.js"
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

const nameField: TextField = { name: "name", label: m.name(), maxLength: 200 }
const codeField: TextField = {
  name: "couponCode",
  label: m.coupon_code(),
  maxLength: 100,
  hint: m.empty_means_the_discount_applies_by_itself_without(),
}
const useFields: TextField[] = [
  {
    name: "usageLimit",
    label: m.usage_limit(),
    type: "number",
    hint: m.how_many_orders_can_use_it_in_total(),
  },
  {
    name: "perCustomerLimit",
    label: m.per_customer_limit(),
    type: "number",
    hint: m.empty_means_unlimited(),
  },
  { name: "startsAt", label: m.starts_at(), type: "datetime-local" },
  { name: "endsAt", label: m.ends_at(), type: "datetime-local" },
]
const priorityField: TextField = {
  name: "priority",
  label: m.priority(),
  type: "number",
  hint: m.with_several_promotions_the_higher_number_is_applied(),
}

const toggles: { name: "enabled" | "applyToContract"; label: string; hint?: string }[] = [
  { name: "enabled", label: m.enabled() },
  {
    name: "applyToContract",
    label: m.apply_to_contract_prices(),
    hint: m.also_discount_prices_agreed_with_a_company(),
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
              {m.generate_a_random_code()}
            </Button>
          ) : null}
        </fieldset>
      </Container>
      {kind === "custom" ? (
        <Container className="flex flex-col gap-4">
          <RuleEditor
            title={m.conditions()}
            addLabel={m.add_condition()}
            empty={m.no_conditions_every_cart_gets_the_discount()}
            defs={CONDITION_DEFS}
            rules={values.conditions}
            disabled={disabled}
            error={errors.conditions}
            onChange={(conditions) => onChange({ ...values, conditions })}
          />
          <RuleEditor
            title={m.actions()}
            addLabel={m.add_action()}
            empty={m.add_what_the_buyer_saves()}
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
          <Heading level="h2">{m.limits_and_dates()}</Heading>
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
          <Heading level="h2">{m.more_settings()}</Heading>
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
              noun={m.promotion_2()}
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
            {mode === "create" ? m.create() : m.save()}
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
