import { Container, Heading, Text } from "@openmers/ui"
import { formatDate, formatMoney } from "../../lib/format"
import { useChannelCurrency } from "../../lib/useChannelCurrency"
import { combinedKinds, DISCOUNT_KINDS } from "./PromotionCombinations"
import { PROMOTION_KINDS, type PromotionKind } from "./promotionKinds"
import type { PromotionFormValues } from "./promotionsForm"
import { CONDITION_DEFS, findDef, type RuleForm } from "./promotionsRules"

type Money = (minor: string) => string
const text = (value: string | boolean | undefined) => (typeof value === "string" ? value : "")

function saving({ code, args }: RuleForm, money: Money): string | null {
  const percent = Number(text(args.bp)) / 100
  const off = percent ? `${percent}% off` : args.amount ? `${money(text(args.amount))} off` : ""
  if (code === "buyXGetY") {
    const buy = args.buyAmount
      ? `spend ${money(text(args.buyAmount))}`
      : `buy ${text(args.buyQuantity)}`
    if (!off || !args.getQuantity || !(args.buyAmount || args.buyQuantity)) return null
    return `When they ${buy}, they get ${text(args.getQuantity)} ${percent === 100 ? "free" : `at ${off}`}`
  }
  if (!off) return null
  if (code === "shippingPercent") return percent === 100 ? "Free shipping" : `${off} shipping`
  if (code === "lineAmount") return `${off} each chosen product`
  return args.productIds || args.collectionIds || args.variantIds
    ? `${off} chosen products`
    : `${off} the order`
}

function condition(rule: RuleForm, money: Money): string | null {
  const { code, args } = rule
  if (code === "minAmount") {
    return args.amount ? `Minimum purchase of ${money(text(args.amount))}` : null
  }
  if (code === "containsProducts" && !args.productIds && !args.collectionIds && !args.variantIds) {
    return args.minQuantity ? `At least ${text(args.minQuantity)} items` : null
  }
  if (code === "shipsTo") return args.countries ? `Delivered to ${text(args.countries)}` : null
  return findDef(CONDITION_DEFS, code)?.description ?? null
}

const day = (value: string) => formatDate(new Date(value).getTime())
const isDate = (value: string) => !Number.isNaN(new Date(value).getTime())

/** The promotion in plain sentences, next to the form. */
export function PromotionSummary({
  kind,
  values,
  used,
  uniqueCodes,
}: {
  kind: PromotionKind
  values: PromotionFormValues
  used?: number
  uniqueCodes: boolean
}) {
  const currency = useChannelCurrency()
  const money: Money = (minor) => {
    const amount = Number(minor)
    if (Number.isNaN(amount)) return "—"
    return currency ? formatMoney(amount, currency) : minor
  }
  const together = DISCOUNT_KINDS.filter((item) => combinedKinds(values).includes(item.kind))
  const lines = [
    values.couponCode.trim() || uniqueCodes ? "Needs a code" : "Applies by itself",
    ...values.actions.map((rule) => saving(rule, money)),
    ...values.conditions.map((rule) => condition(rule, money)),
    values.usageLimit ? `${values.usageLimit} uses in total` : null,
    values.perCustomerLimit ? `${values.perCustomerLimit} per customer` : null,
    together.length > 0
      ? `Together with ${together.map((item) => item.label.toLowerCase()).join(", ")}`
      : "Not together with other discounts",
    isDate(values.startsAt) ? `From ${day(values.startsAt)}` : null,
    isDate(values.endsAt) ? `Until ${day(values.endsAt)}` : null,
    used === undefined ? null : `Used ${used} times`,
  ].filter((line) => line !== null)

  return (
    <Container className="flex flex-col gap-2">
      <Heading level="h2">{values.couponCode.trim() || values.name.trim() || "Summary"}</Heading>
      <Text size="small" className="text-muted-foreground">
        {PROMOTION_KINDS.find((item) => item.kind === kind)?.title}
        {values.enabled ? "" : " · Disabled"}
      </Text>
      <ul className="flex list-disc flex-col gap-1 pl-4">
        {lines.map((line) => (
          <li key={line} className="txt-compact-small text-foreground">
            {line}
          </li>
        ))}
      </ul>
    </Container>
  )
}
