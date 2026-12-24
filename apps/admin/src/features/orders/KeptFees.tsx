import { Money, Text } from "@openmers/ui"
import { m } from "../../paraglide/messages.js"

/** What the shop's return rules keep from this refund; nothing when the full price goes back. */
export function KeptFees({
  data: { restockingPercent: percent = 0, returnShippingFee: fee = 0 },
  currency,
}: {
  data: { restockingPercent?: number; returnShippingFee?: number }
  currency: string
}) {
  if (percent === 0 && fee === 0) return null
  return (
    <Text size="small">
      {m.kept_from_the_refund({
        detail: percent > 0 ? m.of_the_price({ percent }) : "",
        detail2: percent > 0 && fee > 0 ? m.and() : "",
      })}
      {fee > 0 ? <Money amount={fee} currency={currency} /> : null}
    </Text>
  )
}
