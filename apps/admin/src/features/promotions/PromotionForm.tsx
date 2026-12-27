import { Alert, Button, Container, Heading, Hint, Label, Switch } from "@openmers/ui"
import { type FormEvent, useRef } from "react"
import { TagsField } from "../../components/TagsField"
import { m } from "../../paraglide/messages.js"
import { type ChannelOption, ChannelsField } from "../channels/ChannelsField"
import { PageColumns } from "../shell/PageColumns"
import { PromotionCombinations } from "./PromotionCombinations"
import { audienceChoice, PromotionCondition } from "./PromotionCondition"
import { PromotionMethodCard } from "./PromotionMethodCard"
import { PromotionMinimum } from "./PromotionMinimum"
import { PromotionSummary } from "./PromotionSummary"
import { PromotionTextField, type TextField } from "./PromotionTextField"
import { PromotionValue } from "./PromotionValue"
import type { PromotionKind } from "./promotionKinds"
import type { FieldErrors, PromotionFormValues } from "./promotionsForm"
import { ACTION_DEFS, CONDITION_DEFS } from "./promotionsRules"
import { RuleEditor } from "./RuleEditor"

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
  hint: m.of_the_same_priority_the_best_one_wins(),
}

const toggles: { name: "enabled" | "applyToContract"; label: string; hint?: string }[] = [
  { name: "enabled", label: m.enabled() },
  {
    name: "applyToContract",
    label: m.apply_to_contract_prices(),
    hint: m.also_discount_prices_agreed_with_a_company(),
  },
]

/** An answer of the server comes after the button at the end was pressed. */
const reveal = (node: HTMLElement | null) => node?.scrollIntoView?.({ block: "center" })

/** Controlled promotion fields; the caller validates with the contract schemas. */
export function PromotionForm({
  mode,
  kind,
  used,
  savedCode,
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
  /** The code buyers can use already. */
  savedCode?: string | null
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
  const form = useRef<HTMLFormElement>(null)
  const rules = { values, disabled, onChange }

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    onSubmit()
    // The button is at the end of a long form: show the first thing to correct.
    requestAnimationFrame(() => {
      const first = form.current?.querySelector<HTMLElement>('[aria-invalid="true"], [data-error]')
      first?.scrollIntoView?.({ block: "center" })
      first?.focus({ preventScroll: true })
    })
  }

  const main = (
    <>
      {errors.form ? (
        <div ref={reveal}>
          <Alert variant="error">{errors.form}</Alert>
        </div>
      ) : null}
      <PromotionMethodCard {...fields} mode={mode} savedCode={savedCode} disabled={disabled} />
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
          {kind === "buyXGetY" ? null : <PromotionMinimum {...rules} kind={kind} />}
          <PromotionCondition {...rules} choice={audienceChoice(kind)} error={errors.conditions} />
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
          <TagsField
            id="promotion-tag"
            value={values.tags}
            hint={m.only_your_team_sees_them_the_search_finds()}
            onChange={(tags) => onChange({ ...values, tags })}
          />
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
    <form ref={form} onSubmit={submit} noValidate>
      <PageColumns
        main={main}
        aside={<PromotionSummary kind={kind} values={values} used={used} />}
      />
    </form>
  )
}
