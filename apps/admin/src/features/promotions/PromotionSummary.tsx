import { Container, Heading, Text } from "@openmers/ui"
import { formatDate, formatMoney } from "../../lib/format"
import { countryName } from "../../lib/recordLookup"
import { lower } from "../../lib/text"
import { useChannelCurrency } from "../../lib/useChannelCurrency"
import { m } from "../../paraglide/messages.js"
import { combinedKinds, DISCOUNT_KINDS } from "./PromotionCombinations"
import { PROMOTION_KINDS, type PromotionKind } from "./promotionKinds"
import type { PromotionFormValues } from "./promotionsForm"
import { CONDITION_DEFS, findDef, type RuleForm } from "./promotionsRules"

type Money = (minor: string) => string
const text = (value: string | boolean | undefined) => (typeof value === "string" ? value : "")

function saving({ code, args }: RuleForm, money: Money): string | null {
  const percent = Number(text(args.bp)) / 100
  const off = percent
    ? m.off_2({ percent })
    : args.amount
      ? m.off_3({ amount: money(text(args.amount)) })
      : ""
  if (code === "buyXGetY") {
    const buy = args.buyAmount
      ? m.spend({ buyAmount: money(text(args.buyAmount)) })
      : m.buy({ buyQuantity: text(args.buyQuantity) })
    if (!off || !args.getQuantity || !(args.buyAmount || args.buyQuantity)) return null
    return m.when_they_they_get({
      buy,
      getQuantity: text(args.getQuantity),
      off: percent === 100 ? lower(m.free()) : m.at({ off }),
    })
  }
  if (!off) return null
  if (code === "shippingPercent") return percent === 100 ? m.free_shipping() : m.shipping_2({ off })
  if (code === "lineAmount") {
    return args.oncePerOrder ? m.once_per_order({ off }) : m.each_chosen_product({ off })
  }
  return args.productIds || args.collectionIds || args.variantIds
    ? m.chosen_products({ off })
    : m.the_order({ off })
}

function condition(rule: RuleForm, money: Money): string | null {
  const { code, args } = rule
  if (code === "minAmount") {
    return args.amount ? m.minimum_purchase_of({ amount: money(text(args.amount)) }) : null
  }
  if (code === "containsProducts" && !args.productIds && !args.collectionIds && !args.variantIds) {
    return args.minQuantity ? m.at_least_items({ minQuantity: text(args.minQuantity) }) : null
  }
  if (code === "shipsTo")
    return args.countries ? m.delivered_to({ countries: countryList(text(args.countries)) }) : null
  return findDef(CONDITION_DEFS, code)?.description ?? null
}

/** Names of comma separated country codes. */
const countryList = (codes: string) =>
  codes
    .split(",")
    .map((code) => countryName(code.trim()))
    .join(", ")

const day = (value: string) => formatDate(new Date(value).getTime())
const isDate = (value: string) => !Number.isNaN(new Date(value).getTime())

/** The promotion in plain sentences, next to the form. */
export function PromotionSummary({
  kind,
  values,
  used,
}: {
  kind: PromotionKind
  values: PromotionFormValues
  used?: number
}) {
  const currency = useChannelCurrency()
  const money: Money = (minor) => {
    const amount = Number(minor)
    if (Number.isNaN(amount)) return "—"
    return currency ? formatMoney(amount, currency) : minor
  }
  const together = DISCOUNT_KINDS.filter((item) => combinedKinds(values).includes(item.kind))
  const lines = [
    values.method !== "automatic" ? m.needs_a_code() : m.applies_by_itself(),
    ...values.actions.map((rule) => saving(rule, money)),
    ...values.conditions.map((rule) => condition(rule, money)),
    values.usageLimit ? m.uses_in_total({ usageLimit: values.usageLimit }) : null,
    values.perCustomerLimit ? m.per_customer({ perCustomerLimit: values.perCustomerLimit }) : null,
    together.length > 0
      ? m.together_with({ together: together.map((item) => lower(item.label)).join(", ") })
      : m.not_together_with_other_discounts(),
    isDate(values.startsAt) ? m.from_4({ startsAt: day(values.startsAt) }) : null,
    isDate(values.endsAt) ? m.until({ endsAt: day(values.endsAt) }) : null,
    used === undefined ? null : m.used_times({ used }),
  ].filter((line) => line !== null)

  const code = values.method === "automatic" ? "" : values.couponCode.trim()
  const title = code || values.name.trim() || m.summary()
  const shown = PROMOTION_KINDS.find((item) => item.kind === kind)

  return (
    <Container className="flex flex-col gap-2">
      <Heading level="h2">{title}</Heading>
      <Text size="small" className="flex items-center gap-2 text-muted-foreground">
        {shown ? <shown.icon aria-hidden className="size-4 shrink-0" /> : null}
        {shown?.title}
        {values.enabled ? "" : m.disabled_2()}
      </Text>
      <ul className="flex list-disc flex-col gap-1 ps-4">
        {lines.map((line) => (
          <li key={line} className="text-sm text-foreground">
            {line}
          </li>
        ))}
      </ul>
    </Container>
  )
}
