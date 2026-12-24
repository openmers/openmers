import { Money, Text } from "@openmers/ui"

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
      Kept from the refund: {percent > 0 ? `${percent}% of the price` : null}
      {percent > 0 && fee > 0 ? " and " : null}
      {fee > 0 ? <Money amount={fee} currency={currency} /> : null}
    </Text>
  )
}
