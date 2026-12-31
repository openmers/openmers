import { type AfterStep, afterConfig } from "@openmers/contract/offers"
import { CreditCard } from "@openmers/ui/icons"
import { m } from "../../../paraglide/messages.js"
import type { Offer } from "../kinds"
import type { Flow, FlowEdge } from "./types"

/** The offer that follows a yes or a no to the one at `index`; `pay` when none does. */
export function follows(steps: readonly Pick<AfterStep, "when">[], index: number, yes: boolean) {
  const next = steps.findIndex(
    ({ when }, at) => at > index && (when === "always" || (when === "accepted") === yes),
  )
  return next < 0 ? "pay" : String(next)
}

/** The offers after an order, with the way each answer leads to. */
export function afterFlow({ config, stats }: Offer): Flow {
  const { steps, products, collections, minAmount, customers, countries, minutes } =
    afterConfig.parse(config)
  const narrow =
    products.length + collections.length + countries.length + minAmount > 0 || customers !== "all"
  const edges = steps.flatMap((_, index): FlowEdge[] => {
    const from = String(index)
    const [yes, no] = [follows(steps, index, true), follows(steps, index, false)]
    if (yes === no) return [{ from, to: yes }]
    return [
      { from, to: yes, label: m.offers_flow_yes() },
      { from, to: no, label: m.offers_flow_no(), dashed: true },
    ]
  })
  return {
    title: m.offers_flow_offers(),
    trigger: [
      m.offers_flow_order(),
      narrow ? m.offers_flow_some() : m.offers_flow_every(),
      m.offers_flow_minutes({ count: minutes }),
    ].join(" · "),
    nodes: [
      ...steps.map((step, index) => ({
        id: String(index),
        col: index,
        row: index > 0 && step.when === "declined" ? 1 : 0,
        number: index + 1,
        title: m.offers_flow_offer({ number: index + 1 }),
        foot: m.offers_flow_after_order(),
        text: step.product ? undefined : m.offers_flow_no_product(),
        count: m.offers_flow_answers(stats.answers?.[index] ?? { accepted: 0, declined: 0 }),
        on: Boolean(step.product),
        opens: { step: String(index) },
      })),
      {
        id: "pay",
        col: steps.length,
        row: 0,
        icon: CreditCard,
        title: m.offers_flow_pay(),
        text: m.offers_flow_pay_text(),
        foot: "",
        on: true,
      },
    ],
    edges: [{ from: "trigger", to: steps.length > 0 ? "0" : "pay", dashed: true }, ...edges],
  }
}
