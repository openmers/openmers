import { asksEmail, type PopupKind, sliceColor } from "@openmers/contract/offers"
import { Gift, Ticket } from "@openmers/ui/icons"
import { m } from "../../../paraglide/messages.js"
import { getLocale } from "../../../paraglide/runtime.js"
import { type Config, is, type OfferField, type OfferFieldGroup, percentOff } from "./types"

const asks = ({ type }: Config) => asksEmail(type as PopupKind)
const one = ({ type }: Config) => type === "signup" || type === "scratch"
/** Something is won, so there is a code to set up. */
const gives = (config: Config) =>
  config.type === "wheel" || (one(config) && config.reward !== "none")

/** How often a slice comes, out of all that are drawn. */
function chance({ weight }: Config, { prizes }: Config): string {
  const all = (prizes as Config[]).reduce((sum, prize) => sum + Number(prize.weight), 0)
  const share = all > 0 ? Number(weight) / all : 0
  return share.toLocaleString(getLocale(), { style: "percent", maximumFractionDigits: 1 })
}

const REWARD: OfferField[] = [
  {
    type: "choice",
    key: "reward",
    label: m.offers_reward(),
    options: [
      { value: "percent", label: m.offers_reward_percent() },
      { value: "amount", label: m.offers_reward_amount() },
      { value: "shipping", label: m.offers_reward_shipping() },
      { value: "none", label: m.offers_discount_none() },
    ],
  },
  { type: "percent", key: "bp", label: m.offers_discount(), when: is("reward", "percent") },
  { type: "money", key: "amount", label: m.offers_discount(), when: is("reward", "amount") },
]

export const popupDiscount: OfferFieldGroup[] = [
  {
    title: m.offers_reward(),
    icon: Gift,
    tab: "discount",
    when: asks,
    fields: [
      ...REWARD.map((field) => ({
        ...field,
        when: (config: Config) => one(config) && (field.when?.(config, config) ?? true),
      })),
      {
        type: "list",
        key: "prizes",
        label: m.offers_prizes(),
        row: m.offers_slice(),
        hint: m.offers_prizes_hint(),
        badges: (row, root) => [
          ...percentOff(row, "reward"),
          `${m.offers_weight()}: ${chance(row, root)}`,
        ],
        color: sliceColor,
        add: m.offers_add_prize(),
        start: { label: "", reward: "percent", bp: 1000, amount: 1000, weight: 10 },
        max: 8,
        when: is("type", "wheel"),
        fields: [
          { type: "text", key: "label", label: m.offers_prize(), max: 40 },
          ...REWARD,
          {
            type: "number",
            key: "weight",
            label: m.offers_weight(),
            hint: m.offers_weight_hint(),
            min: 0,
            max: 100,
          },
        ],
      },
    ],
  },
  {
    title: m.offers_reward_code(),
    icon: Ticket,
    tab: "discount",
    when: gives,
    fields: [
      {
        type: "money",
        key: "minAmount",
        label: m.offers_min_amount(),
        hint: m.offers_min_amount_hint(),
        when: gives,
      },
      {
        type: "text",
        key: "codePrefix",
        label: m.offers_code_prefix(),
        hint: m.offers_code_prefix_hint(),
        max: 12,
        when: gives,
      },
      {
        type: "number",
        key: "codeDays",
        label: m.offers_code_days(),
        hint: m.offers_code_days_hint(),
        min: 0,
        max: 365,
        when: gives,
      },
      { type: "switch", key: "mailCode", label: m.offers_mail_code(), when: gives },
    ],
  },
]
