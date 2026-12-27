import { Checkbox, Container, Heading, Hint, Label } from "@openmers/ui"
import { ChoiceField } from "../../components/ChoiceField"
import { RecordListField } from "../../components/RecordListField"
import { m } from "../../paraglide/messages.js"
import { BuyXGetYFields } from "./BuyXGetYFields"
import { chooseRule, type PromotionKind } from "./promotionKinds"
import type { PromotionFormValues } from "./promotionsForm"
import { ACTION_DEFS, findDef, type RuleForm } from "./promotionsRules"
import { RuleFields } from "./RuleFields"
import { FILTERS } from "./ruleGroups"

const VALUE = [
  { value: "linePercent", label: m.percentage() },
  { value: "amount", label: m.fixed_amount() },
]

/** What the promotion saves, asked the way its kind needs it. */
export function PromotionValue({
  kind,
  values,
  disabled,
  error,
  onChange,
}: {
  kind: PromotionKind
  values: PromotionFormValues
  disabled: boolean
  error?: string
  onChange: (values: PromotionFormValues) => void
}) {
  const [rule] = values.actions
  const def = rule && findDef(ACTION_DEFS, rule.code)
  if (!rule || !def) return null
  const change = (next: RuleForm) => onChange({ ...values, actions: [next] })
  const shared = { def, rule, disabled, onChange: change }

  function chooseValue(value: string) {
    const code = value === "linePercent" ? value : kind === "order" ? "orderAmount" : "lineAmount"
    const kept = Object.fromEntries(FILTERS.map((name) => [name, rule?.args[name] ?? ""]))
    const [next] = chooseRule(values.actions, [rule?.code ?? ""], code)
    if (next) change({ ...next, args: { ...next.args, ...(kind === "products" ? kept : {}) } })
  }

  const shipsTo = values.conditions.find(({ code }) => code === "shipsTo")
  function chooseCountries(countries: string) {
    const rules =
      shipsTo && countries
        ? values.conditions
        : chooseRule(values.conditions, ["shipsTo"], countries ? "shipsTo" : null)
    onChange({
      ...values,
      conditions: rules.map((item) =>
        item.code === "shipsTo" ? { ...item, args: { countries } } : item,
      ),
    })
  }

  return (
    <Container className="flex flex-col gap-4">
      <Heading level="h2">{kind === "buyXGetY" ? m.buy_x_get_y() : m.discount_value()}</Heading>
      {kind === "buyXGetY" ? <BuyXGetYFields {...shared} /> : null}
      {kind === "products" || kind === "order" ? (
        <>
          <ChoiceField
            id="value-type"
            label={m.type()}
            value={rule.code === "linePercent" ? "linePercent" : "amount"}
            options={VALUE}
            disabled={disabled}
            onChange={chooseValue}
          />
          <RuleFields {...shared} only={[rule.code === "linePercent" ? "bp" : "amount"]} />
          {rule.code === "lineAmount" ? (
            <div className="flex flex-col gap-1">
              <div className="flex items-center gap-2">
                <Checkbox
                  id="once-per-order"
                  checked={rule.args.oncePerOrder === true}
                  disabled={disabled}
                  onCheckedChange={(checked) =>
                    change({ ...rule, args: { ...rule.args, oncePerOrder: checked === true } })
                  }
                />
                <Label htmlFor="once-per-order">{m.only_once_per_order()}</Label>
              </div>
              <Hint>{m.if_not_ticked_it_comes_off_each_unit()}</Hint>
            </div>
          ) : null}
        </>
      ) : null}
      {kind === "products" ? (
        <section className="flex flex-col gap-3">
          <Heading level="h3">{m.applies_to()}</Heading>
          <RuleFields {...shared} only={FILTERS} />
        </section>
      ) : null}
      {kind === "shipping" ? (
        <>
          <RuleFields {...shared} only={["bp", "maxFee"]} />
          <div className="flex flex-col gap-1">
            <RecordListField
              id="ships-to"
              label={m.countries()}
              type="country"
              value={typeof shipsTo?.args.countries === "string" ? shipsTo.args.countries : ""}
              disabled={disabled}
              onChange={chooseCountries}
            />
            {shipsTo ? null : <Hint>{m.no_choice_means_every_country()}</Hint>}
          </div>
        </>
      ) : null}
      {error ? (
        <Hint variant="error" aria-live="polite" data-error>
          {error}
        </Hint>
      ) : null}
    </Container>
  )
}
