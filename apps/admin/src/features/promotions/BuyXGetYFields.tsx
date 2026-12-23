import { Heading } from "@openmers/ui"
import { useState } from "react"
import { ChoiceField } from "../../components/ChoiceField"
import type { RuleDef, RuleForm } from "./promotionsRules"
import { RuleFields } from "./RuleFields"

const BUY = [
  { value: "buyQuantity", label: "A number of items" },
  { value: "buyAmount", label: "An amount of money" },
]
const SAVE = [
  { value: "free", label: "Free" },
  { value: "bp", label: "Percentage off" },
  { value: "amount", label: "Amount off each" },
]

/** What the customer buys, what they get and what they save on it. */
export function BuyXGetYFields({
  def,
  rule,
  disabled,
  onChange,
}: {
  def: RuleDef
  rule: RuleForm
  disabled: boolean
  onChange: (rule: RuleForm) => void
}) {
  // an empty amount cannot tell which of the two was chosen
  const [buy, setBuy] = useState(rule.args.buyAmount ? "buyAmount" : "buyQuantity")
  const [save, setSave] = useState(() => {
    if (rule.args.amount) return "amount"
    return rule.args.bp === "10000" ? "free" : "bp"
  })
  const set = (args: RuleForm["args"]) => onChange({ ...rule, args: { ...rule.args, ...args } })
  const shared = { def, rule, disabled, onChange }

  return (
    <>
      <section className="flex flex-col gap-3">
        <Heading level="h3">Customer buys</Heading>
        <ChoiceField
          id="buy-what"
          label="They have to buy"
          value={buy}
          options={BUY}
          disabled={disabled}
          onChange={(next) => {
            setBuy(next)
            set({ buyQuantity: "", buyAmount: "" })
          }}
        />
        <RuleFields
          {...shared}
          only={[buy, "buyProductIds", "buyCollectionIds", "buyVariantIds"]}
        />
      </section>
      <section className="flex flex-col gap-3">
        <Heading level="h3">Customer gets</Heading>
        <RuleFields
          {...shared}
          only={["getQuantity", "getProductIds", "getCollectionIds", "getVariantIds"]}
        />
        <ChoiceField
          id="buy-save"
          label="At this price"
          value={save}
          options={SAVE}
          disabled={disabled}
          onChange={(next) => {
            setSave(next)
            set({ bp: next === "free" ? "10000" : "", amount: "" })
          }}
        />
        <RuleFields {...shared} only={save === "free" ? ["maxUses"] : [save, "maxUses"]} />
      </section>
    </>
  )
}
